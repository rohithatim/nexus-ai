import asyncio

from .store import pool, worker


async def run():
    async with pool:
        await worker()


if __name__ == "__main__":
    asyncio.run(run())
