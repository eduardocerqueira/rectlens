"""Minimal A2A client: discover rectlens via its agent card and send a message.

uv run --project backend python examples/a2a_client.py "A=0,0,20,20 B=0,5,5,5 C=18,8,6,4"
uv run --project backend python examples/a2a_client.py --data scene.json
"""

import argparse
import json
import uuid
from pathlib import Path

import httpx2


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("text", nargs="?", default="generate 6 mixed")
    parser.add_argument("--data", type=Path, help="JSON file sent as a data part")
    parser.add_argument("--url", default="http://127.0.0.1:8000")
    args = parser.parse_args()

    card = httpx2.get(f"{args.url}/.well-known/agent-card.json").json()
    endpoint = card["supportedInterfaces"][0]["url"]
    print(f"agent: {card['name']} {card['version']} at {endpoint}")
    print("skills:", ", ".join(s["name"] for s in card["skills"]))

    part = {"data": json.loads(args.data.read_text())} if args.data else {"text": args.text}
    request = {
        "jsonrpc": "2.0",
        "id": str(uuid.uuid4()),
        "method": "SendMessage",
        "params": {
            "message": {"messageId": str(uuid.uuid4()), "role": "ROLE_USER", "parts": [part]}
        },
    }
    response = httpx2.post(endpoint, json=request, headers={"A2A-Version": "1.0"}, timeout=30)
    response.raise_for_status()
    for out in response.json()["result"]["message"]["parts"]:
        if "text" in out:
            print("\n" + out["text"])
        else:
            print(f"\n[data part: {len(json.dumps(out['data']))} bytes of analysis JSON]")


if __name__ == "__main__":
    main()
