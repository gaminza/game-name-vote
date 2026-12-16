"""Live poll checks for browser and network repeat-vote protection."""
import asyncio
import hashlib
import json
from pathlib import Path
from playwright.async_api import async_playwright, expect

ARTIFACTS = Path('/tmp/browser/browser-votes')
ARTIFACTS.mkdir(parents=True, exist_ok=True)
BLOCKED = 'Esta conexão já foi usada por outro navegador. Para votar, use outra conexão.'


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={'width': 1280, 'height': 1800})
        page = await context.new_page()
        page.on('pageerror', lambda e: print('PAGEERROR:', e))
        other_context = await browser.new_context(viewport={'width': 1280, 'height': 1800})
        other_page = await other_context.new_page()
        other_page.on('pageerror', lambda e: print('OTHER PAGEERROR:', e))
        try:
            async with page.expect_response(lambda r: '/rest/v1/poll_options' in r.url) as options_response:
                await page.goto('http://localhost:8080', wait_until='domcontentloaded')
            response = await options_response.value
            endpoint = response.url.split('/rest/v1/')[0] + '/rest/v1/'
            headers = {k: v for k, v in (await response.request.all_headers()).items() if k in ('apikey', 'authorization')}
            headers['content-type'] = 'application/json'
            await expect(page.locator('[data-hydrated="true"]')).to_be_visible()
            first = page.get_by_role('checkbox', name='01 Less Fire', exact=True)
            await expect(first).to_be_enabled()
            token = next(c['value'] for c in await context.cookies() if c['name'] == 'poll-browser')
            voter_hash = digest(token)
            await page.locator('label').filter(has=first).click()
            other = page.get_by_role('checkbox', name='Outro Tenho uma ideia diferente', exact=True)
            await page.locator('label').filter(has=other).click()
            await page.get_by_label('Qual é a sua ideia?', exact=True).fill('Teste proteção navegador e conexão')
            await page.get_by_role('button', name='Confirmar meus votos', exact=True).click()
            await expect(page.get_by_role('heading', name='Seus votos estão no jogo!', exact=True)).to_be_visible()
            await page.reload(wait_until='domcontentloaded')
            first = page.get_by_role('checkbox', name='01 Less Fire Você já votou', exact=True)
            await expect(first).to_be_disabled()
            await expect(first).to_be_checked()
            await expect(page.get_by_role('checkbox', name='Outro Você já enviou uma sugestão', exact=True)).to_be_disabled()
            print('OK: the first browser votes and keeps its choices after reload.')

            await other_page.goto('http://localhost:8080', wait_until='domcontentloaded')
            await expect(other_page.get_by_text(BLOCKED, exact=True)).to_be_visible()
            blocked_first = other_page.get_by_role('checkbox', name='01 Less Fire', exact=True)
            await expect(blocked_first).to_be_disabled()
            await expect(other_page.get_by_role('button', name='Confirmar meus votos', exact=True)).to_be_disabled()
            other_token = next(c['value'] for c in await other_context.cookies() if c['name'] == 'poll-browser')
            other_voter_hash = digest(other_token)
            await other_page.screenshot(path=str(ARTIFACTS / 'network-blocked.png'))
            print('OK: a second browser on the same connection is disabled and sees the explanation.')

            network_hash = None
            for ip in ('127.0.0.1', '::1', '::ffff:127.0.0.1', 'localhost'):
                candidate = digest(f'game-name-poll-network-v1:{ip}')
                status = await other_page.request.post(
                    endpoint + 'rpc/browser_network_status', headers=headers,
                    data={'p_token': other_token, 'p_network_hash': candidate},
                )
                assert status.ok
                if await status.json() is True:
                    network_hash = candidate
                    break
            assert network_hash is not None, 'Could not identify the local test connection hash.'

            outsider = await other_page.request.post(endpoint + 'rpc/submit_browser_poll', headers=headers, data={
                'p_token': other_token, 'p_option_ids': [], 'p_suggestion': 'Tentativa de outro navegador',
                'p_network_hash': network_hash,
            })
            assert not outsider.ok and 'NETWORK_BROWSER_CONFLICT' in await outsider.text()
            print('OK: direct submission from the second browser is rejected by the database.')

            second = page.get_by_role('checkbox', name='02 Pex Fire', exact=True)
            await page.locator('label').filter(has=second).click()
            await page.get_by_role('button', name='Confirmar meus votos', exact=True).click()
            await expect(page.get_by_role('heading', name='Seus votos estão no jogo!', exact=True)).to_be_visible()
            state_response = await page.request.post(endpoint + 'rpc/browser_poll_state', headers=headers, data={'p_token': token})
            state = await state_response.json()
            ids = [r['option_id'] for r in state if r['option_id'] is not None]
            assert len(state) == 3 and len(ids) == 2
            print('OK: the authorized browser can still vote on another name.')

            duplicate = {
                'p_token': token, 'p_option_ids': ids, 'p_suggestion': 'Outra sugestão',
                'p_network_hash': network_hash,
            }
            responses = await asyncio.gather(*(
                page.request.post(endpoint + 'rpc/submit_browser_poll', headers=headers, data=duplicate)
                for _ in range(2)
            ))
            for result in responses:
                assert result.ok and await result.json() == 0
            old_path = await page.request.post(endpoint + 'rpc/submit_browser_poll', headers=headers, data={
                'p_token': token, 'p_option_ids': ids, 'p_suggestion': 'Outra sugestão',
            })
            assert not old_path.ok
            print('OK: concurrent duplicates add zero votes and the old unprotected path is closed.')

            invalid_selections = [
                dict(duplicate, p_option_ids=['00000000-0000-4000-8000-000000000000'], p_suggestion=''),
                dict(duplicate, p_option_ids=[], p_suggestion=' '),
                dict(duplicate, p_option_ids=[], p_suggestion='a' * 81),
            ]
            for selection in invalid_selections:
                invalid = await page.request.post(endpoint + 'rpc/submit_browser_poll', headers=headers, data=selection)
                assert not invalid.ok
            direct = await page.request.post(endpoint + 'poll_votes', headers=headers, data={'option_id': ids[0], 'suggestion': None})
            assert not direct.ok
            private = await page.request.get(endpoint + 'poll_votes', headers=headers)
            assert private.status in (401, 403) or (private.ok and await private.json() == [])
            registry = await page.request.get(endpoint + 'poll_network_browsers', headers=headers)
            assert registry.status in (401, 403) or (registry.ok and await registry.json() == [])
            outsider_state = await page.request.post(endpoint + 'rpc/browser_poll_state', headers=headers, data={'p_token': 'a' * 64})
            assert outsider_state.ok and await outsider_state.json() == []
            print('OK: invalid choices and direct writes are blocked; votes and network registrations stay private.')

            ARTIFACTS.joinpath('cleanup.json').write_text(json.dumps({
                'voter_hashes': [voter_hash, other_voter_hash], 'network_hash': network_hash,
            }))
            await page.reload(wait_until='domcontentloaded')
            await expect(page.get_by_role('checkbox', name='02 Pex Fire Você já votou', exact=True)).to_be_disabled()
            await page.screenshot(path=str(ARTIFACTS / 'saved-votes.png'))
        except Exception:
            print(await page.locator('body').aria_snapshot())
            print(await other_page.locator('body').aria_snapshot())
            await page.screenshot(path=str(ARTIFACTS / 'failure.png'))
            raise
        finally:
            await browser.close()


asyncio.run(main())
