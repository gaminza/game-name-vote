import { createServerFn } from "@tanstack/react-start";
import { selectionSchema } from "./poll";
import { browserToken, pollPublicClient, readBrowserVotes } from "./poll-browser.server";

export const getBrowserVotes = createServerFn({ method: "POST" }).handler(async () => readBrowserVotes(browserToken(true)));

export const submitBrowserVotes = createServerFn({ method: "POST" })
  .inputValidator((input) => selectionSchema.parse(input))
  .handler(async ({ data }) => {
    const token = browserToken(false);
    const { data: added, error } = await pollPublicClient().rpc("submit_browser_poll", {
      p_token: token, p_option_ids: data.optionIds, ...(data.other ? { p_suggestion: data.suggestion.trim() } : {}),
    });
    if (error) throw new Error("Não conseguimos guardar seus votos. Tente novamente.");
    return { added, state: await readBrowserVotes(token) };
  });