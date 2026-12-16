"""Minimal MCP client: list rectlens tools and describe a scene.

uv run --project backend python examples/mcp_client.py
"""

import asyncio
import sys

from mcp import Client

SCENE = [
    {"id": "R1", "x": 0, "y": 0, "width": 20, "height": 20},
    {"id": "R2", "x": 0, "y": 5, "width": 5, "height": 5},
    {"id": "R3", "x": 18, "y": 8, "width": 6, "height": 4},
    {"id": "R4", "x": 15, "y": 20, "width": 10, "height": 5},
]


async def main(url: str) -> None:
    async with Client(url) as client:
        tools = await client.list_tools()
        print("tools:", ", ".join(t.name for t in tools.tools))
        result = await client.call_tool("describe_scene", {"rectangles": SCENE})
        for block in result.content:
            print(getattr(block, "text", block))


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000/mcp"))
