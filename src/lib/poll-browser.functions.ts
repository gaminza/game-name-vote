import { createServerFn } from "@tanstack/react-start";
import { selectionSchema } from "./poll";
import { browserToken, pollPublicClient, readBrowserVotes, requestNetworkHash } from "./poll-browser.server";

export const getBrowserVotes = createServerFn({ method: "POST" }).handler(async () => {
  const token = browserToken(true);
  const networkHash = await requestNetworkHash();
  return readBrowserVotes(token, networkHash);
});

export const submitBrowserVotes = createServerFn({ method: "POST" })
  .inputValidator((input) => selectionSchema.parse(input))
  .handler(async ({ data }) => {
    const token = browserToken(false);
    const networkHash = await requestNetworkHash();
    const { data: added, error } = await pollPublicClient().rpc("submit_browser_poll", {
      p_token: token,
      p_option_ids: data.optionIds,
      p_suggestion: data.other ? data.suggestion.trim() : "",
      p_network_hash: networkHash,
    });
    if (error?.message.includes("NETWORK_BROWSER_CONFLICT")) {
      throw new Error("Esta conexão já foi usada por outro navegador. Para votar, use outra conexão.");
    }
    if (error?.message.includes("BROWSER_POLL_ALREADY_VOTED")) {
      return { added: 0, state: await readBrowserVotes(token, networkHash) };
    }
    if (error) throw new Error("Não conseguimos guardar seus votos. Tente novamente.");
    return { added, state: await readBrowserVotes(token, networkHash) };
  });
