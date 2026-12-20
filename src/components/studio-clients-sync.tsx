import { useEffect, useRef } from "react";
import { loadStudioClients, saveStudioClients } from "@/lib/billing";
import { peopleWithEmail, personEmailKey } from "@/lib/people-from-letter";
import { useLetterdue } from "@/lib/store";
import type { Client } from "@/lib/types";

function samePeople(a: Client[], b: Client[]) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function StudioClientsSync() {
  const on = useRef(false);
  const skip = useRef(false);

  useEffect(() => {
    let tick = 0;
    const pull = () => {
      void loadStudioClients()
        .then((r) => {
          if (!r.studio || !r.sharePeople) {
            on.current = false;
            return;
          }
          on.current = true;
          if (skip.current) return;
          const local = useLetterdue.getState();
          const dropped = new Set(local.droppedClientEmails);
          const incoming = peopleWithEmail(r.clients).filter((c) => !dropped.has(personEmailKey(c.email || "")));
          const localClean = peopleWithEmail(local.clients).filter((c) => !dropped.has(personEmailKey(c.email || "")));
          if (!incoming.length && localClean.length) {
            void saveStudioClients({ data: { clients: localClean } }).catch(() => undefined);
            if (!samePeople(localClean, local.clients)) {
              skip.current = true;
              useLetterdue.setState({ clients: localClean });
              window.setTimeout(() => {
                skip.current = false;
              }, 80);
            }
            return;
          }
          const next = incoming;
          if (samePeople(next, local.clients)) return;
          skip.current = true;
          useLetterdue.setState({ clients: next });
          window.setTimeout(() => {
            skip.current = false;
          }, 80);
        })
        .catch(() => {
          on.current = false;
        });
    };
    pull();
    tick = window.setInterval(pull, 4000);
    const onStudio = () => pull();
    window.addEventListener("letterdue-studio", onStudio);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("letterdue-studio", onStudio);
    };
  }, []);

  useEffect(() => {
    let t: number | undefined;
    let last = useLetterdue.getState().clients;
    const unsub = useLetterdue.subscribe((state) => {
      if (!on.current || skip.current || state.clients === last) return;
      last = state.clients;
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        void saveStudioClients({ data: { clients: peopleWithEmail(state.clients as Client[]) } }).catch(() => undefined);
      }, 500);
    });
    return () => {
      unsub();
      window.clearTimeout(t);
    };
  }, []);

  return null;
}
