"""Live browser vote checks. Delete only the test browser hash after running."""
import asyncio
import hashlib
from pathlib import Path
from playwright.async_api import async_playwright, expect

ARTIFACTS = Path('/tmp/browser/browser-votes')
ARTIFACTS.mkdir(parents=True, exist_ok=True)

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1280, 'height': 1800})
        page = await context.new_page()
        page.on('pageerror', lambda e: print('PAGEERROR:', e))
        try:
            async with page.expect_response(lambda r: '/rest/v1/poll_options' in r.url) as options_response:
                await page.goto('http://localhost:8080', wait_until='domcontentloaded')
            response = await options_response.value
            endpoint = response.url.split('/rest/v1/')[0] + '/rest/v1/'
            headers = {k:v for k,v in (await response.request.all_headers()).items() if k in ('apikey','authorization')}
            headers['content-type'] = 'application/json'
            await expect(page.locator('[data-hydrated="true"]')).to_be_visible()
            first = page.get_by_role('checkbox', name='01 Less Fire', exact=True)
            await expect(first).to_be_enabled()
            token = next(c['value'] for c in await context.cookies() if c['name']=='poll-browser')
            ARTIFACTS.joinpath('cleanup-hash.txt').write_text(hashlib.sha256(token.encode()).hexdigest())
            await page.locator('label').filter(has=first).click()
            other = page.get_by_role('checkbox', name='Outro Tenho uma ideia diferente',exact=True)
            await page.locator('label').filter(has=other).click()
            await page.get_by_label('Qual é a sua ideia?',exact=True).fill('Teste proteção navegador')
            await page.get_by_role('button',name='Confirmar meus votos',exact=True).click()
            await expect(page.get_by_role('heading',name='Seus votos estão no jogo!',exact=True)).to_be_visible()
            await page.reload(wait_until='domcontentloaded')
            first = page.get_by_role('checkbox',name='01 Less Fire Você já votou',exact=True)
            await expect(first).to_be_disabled()
            await expect(first).to_be_checked()
            await expect(page.get_by_role('checkbox',name='Outro Você já enviou uma sugestão',exact=True)).to_be_disabled()
            print('OK: browser votes persist after reload and cannot be selected again.')
            second = page.get_by_role('checkbox',name='02 Pex Fire',exact=True)
            await page.locator('label').filter(has=second).click()
            await page.get_by_role('button',name='Confirmar meus votos',exact=True).click()
            await expect(page.get_by_role('heading',name='Seus votos estão no jogo!',exact=True)).to_be_visible()
            state_response = await page.request.post(endpoint+'rpc/browser_poll_state',headers=headers,data={'p_token':token})
            state = await state_response.json()
            ids = [r['option_id'] for r in state if r['option_id'] is not None]
            assert len(state)==3 and len(ids)==2
            duplicate = {'p_token':token,'p_option_ids':ids,'p_suggestion':'Outra sugestão'}
            responses = await asyncio.gather(*(page.request.post(endpoint+'rpc/submit_browser_poll',headers=headers,data=duplicate) for _ in range(2)))
            for result in responses:
                assert result.ok and await result.json()==0
            print('OK: duplicate concurrent submissions add zero votes; other candidates remain allowed.')
            for selection in [dict(duplicate,p_option_ids=['00000000-0000-4000-8000-000000000000']),dict(duplicate,p_suggestion=' '),dict(duplicate,p_suggestion='a'*81)]:
                invalid=await page.request.post(endpoint+'rpc/submit_browser_poll',headers=headers,data=selection)
                assert not invalid.ok
            direct=await page.request.post(endpoint+'poll_votes',headers=headers,data={'option_id':ids[0],'suggestion':None})
            assert not direct.ok
            private=await page.request.get(endpoint+'poll_votes',headers=headers)
            assert private.status in (401,403) or (private.ok and await private.json()==[])
            outsider=await page.request.post(endpoint+'rpc/browser_poll_state',headers=headers,data={'p_token':'a'*64})
            assert outsider.ok and await outsider.json()==[]
            print('OK: invalid choices/direct inserts blocked, individual votes private and another identity cannot read this browser.')
            await page.reload(wait_until='domcontentloaded')
            await expect(page.get_by_role('checkbox',name='02 Pex Fire Você já votou',exact=True)).to_be_disabled()
            await page.screenshot(path=str(ARTIFACTS/'saved-votes.png'))
        except Exception:
            print(await page.locator('body').aria_snapshot())
            raise
        finally:
            await browser.close()

asyncio.run(main())
