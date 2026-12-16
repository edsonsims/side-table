import { fileURLToPath } from "node:url";
import { cli, defineAgent, inference, ServerOptions, voice, llm } from "@livekit/agents";
import { z } from "zod";

import {
  instructionsFor,
  welcome,
  realtimeDefault,
  toolHelp,
  updateParameters,
  toAction,
} from "../dist/montreal/concierge.js";
export default defineAgent({
  entry: async (ctx) => {
    await ctx.connect();
    const participant = await ctx.waitForParticipant("table-laptop");
    const local = ctx.room.localParticipant;
    const send = (text) =>
      local
        .sendText(text, { topic: "mtl.voice", destinationIdentities: [participant.identity] })
        .catch(() => {});
    const call = async (payload) =>
      JSON.parse(
        await local.performRpc({
          destinationIdentity: participant.identity,
          method: "mtl.table",
          payload: JSON.stringify(payload),
        }),
      );
    const tools = {
      readTable: llm.tool({
        description: toolHelp.readTable,
        parameters: z.object({}),
        execute: async () => call({}),
      }),
      updateTable: llm.tool({
        description: toolHelp.updateTable,
        parameters: updateParameters,
        execute: async (fields) => call(toAction(fields)),
      }),
    };
    const initial = await call({});
    const stage =
      initial.screen === "menu" ? "menu" : initial.guide?.stage === "party" ? "party" : "resume";
    const instructions = instructionsFor(initial.language === "fr-CA");
    const agent = voice.Agent.create({ instructions, tools });
    const model = process.env.MTL_VOICE_MODEL || realtimeDefault;
    const realtime = model.startsWith("openai/gpt-realtime");
    const session = new voice.AgentSession({
      llm: realtime
        ? new inference.RealtimeModel({ model })
        : new inference.DuplexModel({
            model,
            modelOptions: {
              delegation: "responses",
              responsesOptions: { instructions, parallelToolCalls: false },
            },
          }),
    });
    const caption = (role, text) => send(JSON.stringify({ role, text: text.slice(0, 750) }));
    session.on(voice.AgentSessionEventTypes.UserInputTranscribed, (e) => {
      if (e.isFinal && e.transcript) void caption("guest", e.transcript);
    });
    session.on(voice.AgentSessionEventTypes.ConversationItemAdded, ({ item }) => {
      if (item.role === "assistant" && item.textContent && !item.interrupted)
        void caption("concierge", item.textContent);
    });
    session.on(voice.AgentSessionEventTypes.Error, () => void send("error"));
    await session.start({
      room: ctx.room,
      agent,
      inputOptions: { participantIdentity: participant.identity },
      outputOptions: { audioEnabled: true },
      record: false,
    });
    await send("ready");
    if (realtime)
      session.generateReply({
        instructions: welcome(initial.language === "fr-CA", stage),
        toolChoice: "none",
      });
  },
});
cli.runApp(
  new ServerOptions({
    agent: fileURLToPath(import.meta.url),
    agentName: "montreal-concierge",
    numIdleProcesses: 1,
    host: "127.0.0.1",
    port: Number(process.env.MONTREAL_HEALTH_PORT || 0),
  }),
);
