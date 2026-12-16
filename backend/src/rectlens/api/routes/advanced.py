"""Advanced mode (LLM) endpoints. The vendor API key travels in the ``X-LLM-API-Key`` header,
never in the body, so it cannot leak through validation errors or request logs."""

import base64
import binascii
import re
from typing import Annotated

from fastapi import APIRouter, Depends, Header
from pydantic import BaseModel, ConfigDict, Field

from rectlens.api.schemas import RectangleIn
from rectlens.config import Settings, SettingsDep, Vendor
from rectlens.services import llm
from rectlens.services.llm import ChatTurn

router = APIRouter(prefix="/advanced", tags=["advanced"])

MAX_IMAGE_BYTES = 5 * 1024 * 1024
_DATA_URL = re.compile(r"^data:(image/(?:png|jpeg|webp));base64,(.+)$", re.DOTALL)

ApiKey = Annotated[
    str | None,
    Header(
        alias="X-LLM-API-Key",
        max_length=500,
        description="Vendor API key, sent per request and never stored. "
        "Optional when the server has its own key for the vendor.",
    ),
]


def get_model_factory() -> llm.ModelFactory:
    """Dependency so tests can swap in pydantic-ai's TestModel / FunctionModel."""
    return llm.build_model


FactoryDep = Annotated[llm.ModelFactory, Depends(get_model_factory)]


class LLMChoice(BaseModel):
    vendor: Vendor | None = Field(default=None, description="Defaults to the server's vendor")
    model: str | None = Field(default=None, max_length=200)
    base_url: str | None = Field(default=None, max_length=500, pattern=r"^https?://")


class VisionRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "llm": {"vendor": "anthropic", "model": "claude-opus-5-5"},
                    "rectangles": [
                        {"id": "R1", "x": 0, "y": 0, "width": 140, "height": 100},
                        {"id": "R2", "x": 120, "y": 40, "width": 70, "height": 20},
                    ],
                    "image": "data:image/png;base64,iVBORw0KGgo...",
                }
            ]
        }
    )

    llm: LLMChoice = LLMChoice()
    rectangles: list[RectangleIn] = Field(min_length=2)
    image: str = Field(description="PNG, JPEG or WebP data URL of the canvas")


class ChatRequest(BaseModel):
    llm: LLMChoice = LLMChoice()
    message: str = Field(min_length=1, max_length=4000)
    rectangles: list[RectangleIn] = Field(default_factory=list)
    history: list[ChatTurn] = Field(default_factory=list, max_length=40)


class VendorOut(BaseModel):
    vendor: Vendor
    default_model: str | None
    suggestions: list[str]
    needs_api_key: bool
    needs_base_url: bool
    server_configured: bool = Field(description="Usable without a key from the browser")


def _config(choice: LLMChoice, api_key: str | None, settings: Settings) -> llm.LLMConfig:
    if choice.base_url and not settings.llm_allow_custom_base_url:
        raise llm.LLMError(400, "llm_base_url_forbidden", "this server does not accept base URLs")
    return llm.LLMConfig.resolve(
        settings,
        vendor=choice.vendor,
        model=choice.model,
        api_key=api_key,
        base_url=choice.base_url,
    )


def _decode_image(data_url: str) -> tuple[bytes, str]:
    match = _DATA_URL.match(data_url)
    if not match:
        raise ValueError("image must be a PNG, JPEG or WebP data URL")
    try:
        data = base64.b64decode(match.group(2), validate=True)
    except binascii.Error as exc:
        raise ValueError("image is not valid base64") from exc
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError(f"image is larger than {MAX_IMAGE_BYTES // 1024 // 1024} MB")
    return data, match.group(1)


@router.get("/vendors", summary="Supported LLM vendors and model suggestions")
def vendors(settings: SettingsDep) -> list[VendorOut]:
    server_ready = llm.server_llm_available(settings)
    return [
        VendorOut(
            vendor=v,
            default_model=llm.DEFAULT_MODELS[v],
            suggestions=llm.model_suggestions(v),
            needs_api_key=v is not Vendor.OPENAI_COMPATIBLE,
            needs_base_url=v is Vendor.OPENAI_COMPATIBLE,
            server_configured=server_ready and v == settings.llm_vendor,
        )
        for v in Vendor
    ]


@router.post("/vision", summary="LLM classifies the canvas image; the engine verifies it")
async def vision(
    body: VisionRequest, settings: SettingsDep, factory: FactoryDep, api_key: ApiKey = None
) -> llm.VisionResult:
    image, media_type = _decode_image(body.image)
    return await llm.vision_check(
        body.rectangles,
        image,
        media_type,
        config=_config(body.llm, api_key, settings),
        settings=settings,
        factory=factory,
    )


@router.post("/chat", summary="Natural-language request: answer plus canvas actions")
async def chat(
    body: ChatRequest, settings: SettingsDep, factory: FactoryDep, api_key: ApiKey = None
) -> llm.ChatResult:
    if len(body.rectangles) > settings.max_scene_rectangles:
        raise ValueError(f"a scene accepts at most {settings.max_scene_rectangles} rectangles")
    return await llm.chat(
        body.message,
        body.rectangles,
        body.history,
        config=_config(body.llm, api_key, settings),
        settings=settings,
        factory=factory,
    )
