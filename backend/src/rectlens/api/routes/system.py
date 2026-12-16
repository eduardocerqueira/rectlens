from fastapi import APIRouter

from rectlens import __version__
from rectlens.api.schemas import HealthOut, InfoOut, LogLevelBody
from rectlens.config import SettingsDep
from rectlens.log import get_log_level, get_logger, set_log_level
from rectlens.services.llm import server_llm_available

router = APIRouter(tags=["system"])
log = get_logger("api.system")

REPO_URL = "https://github.com/eduardocerqueira/rectlens"


@router.get("/health", summary="Liveness probe")
def health() -> HealthOut:
    return HealthOut(status="ok", version=__version__)


@router.get("/info", summary="Application metadata")
def info(settings: SettingsDep) -> InfoOut:
    return InfoOut(
        name="rectlens",
        version=__version__,
        modes=["basic", "advanced"],
        server_llm=server_llm_available(settings),
        log_level=get_log_level(),
        max_scene_rectangles=settings.max_scene_rectangles,
        links={"repository": REPO_URL, "swagger": "/docs", "redoc": "/redoc"},
    )


@router.get("/settings/log-level", summary="Current log level")
def read_log_level() -> LogLevelBody:
    return LogLevelBody.model_validate({"level": get_log_level()})


@router.put("/settings/log-level", summary="Change the log level at runtime")
def update_log_level(body: LogLevelBody) -> LogLevelBody:
    set_log_level(body.level)
    log.warning("log level changed to %s", body.level)
    return body
