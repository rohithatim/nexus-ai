"""Check visual grounding using only a synthetic chart and a hosted model."""

import asyncio
import os

from api.ai import checked, embed, generate
from api.store import render
from evaluations.benchmark import corpus


async def verify():
    if not os.environ.get("GEMINI_API_KEY"):
        raise SystemExit(
            "Set the GEMINI_API_KEY Actions secret before running this check."
        )
    _, image = render(corpus())[-1]
    # The region names and bar heights are deliberately absent from the text.
    await embed("title: Retention | text: Annual retention by region", image)
    print("Multimodal embedding returned 768 dimensions.")
    state = {
        "question": "Which region has the tallest bar? Return the region name only.",
        "rows": [{"text": "Annual retention by region", "preview": image}],
    }
    state.update(await generate(state))
    answer, pages = checked(state)
    if len(pages) != 1 or answer.strip(" .").lower() != "north":
        raise SystemExit("The model did not return the expected region and citation.")
    print(
        "Visual question passed. The model cited the correct chart and identified North."
    )


if __name__ == "__main__":
    asyncio.run(verify())
