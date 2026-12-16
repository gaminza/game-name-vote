"""Run with Python Playwright against the local app. Only creates identified test votes."""
import asyncio
from playwright.async_api import async_playwright, expect

TEST_SUGGESTION = "Verificação da regra de segurança 47b4cb7e"
TEST_VOTE_ID = "00000000-0000-4000-8000-0000000047b4"

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width": 1280, "height": 1800})
        page.on("pageerror", lambda e: print("PAGEERROR:", e))
        page.on("console", lambda m: m.type == "error" and print("CONSOLE:", m.text))
        try:
            await page.goto("http://localhost:8080", wait_until="domcontentloaded")
            await expect(page.locator('[data-hydrated="true"]')).to_be_visible()
            option_id = await page.get_by_role("checkbox", name="01 Less Fire", exact=True).input_value()
            other = page.get_by_role("checkbox", name="Outro Tenho uma ideia diferente", exact=True)
            await page.locator("label").filter(has=other).click()
            await page.get_by_label("Qual é a sua ideia?", exact=True).fill(TEST_SUGGESTION)
            async with page.expect_response(lambda r: "/rest/v1/poll_votes" in r.url and r.request.method == "POST") as response_info:
                await page.get_by_role("button", name="Confirmar meus votos", exact=True).click()
            response = await response_info.value
            assert response.ok
            await expect(page.get_by_role("heading", name="Seus votos estão no jogo!", exact=True)).to_be_visible()
            print("OK: valid suggestion accepted without sign-in.")
            headers = {k: v for k, v in (await response.request.all_headers()).items() if k in ("apikey", "authorization", "content-type")}
            endpoint = response.url
            for row in [
                {"option_id": None, "suggestion": None},
                {"option_id": None, "suggestion": " "},
                {"option_id": None, "suggestion": "a" * 81},
                {"option_id": option_id, "suggestion": TEST_SUGGESTION},
                {"option_id": "00000000-0000-4000-8000-000000000000", "suggestion": None},
            ]:
                rejected = await page.request.post(endpoint, headers=headers, data=row)
                assert not rejected.ok
                assert (await rejected.json())["code"] == "42501", "Invalid votes must be rejected by the access policy."
            print("OK: direct invalid writes rejected by the access policy.")
            accepted = await page.request.post(endpoint, headers=headers, data={"id": TEST_VOTE_ID, "option_id": option_id, "suggestion": None})
            assert accepted.ok
            print("OK: valid candidate vote accepted.")
            private_read = await page.request.get(endpoint, headers=headers)
            assert private_read.status in (401, 403) or (private_read.ok and await private_read.json() == []), "No individual vote may be returned."
            print("OK: individual votes remain private.")
        except Exception:
            print(await page.locator("body").aria_snapshot())
            raise
        finally:
            await browser.close()

asyncio.run(main())