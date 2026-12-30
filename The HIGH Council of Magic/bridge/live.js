// Walking together: tells the other screen where I am, and shows where they are.
// A channel has every (ms between updates while walking), send(state) and listen(next),
// where next gets everyone else as [{ id, ...state }].
const scene = window.bridgeScene;
const line = document.getElementById("live");
const words = document.getElementById("live-words");
const names = { nin: "Nin", emma: "Emma" };

export function walkTogether(channel, whoAmI) {
  let others = [], partner = null, sent = "", sentAt = 0, greeted = 0, ended = false;
  const heardMeets = new Map();

  function tell(force) {
    const state = scene?.tell(whoAmI() ?? "nin");
    if (!state) return;
    const { place, ...rest } = state;
    const now = performance.now(), walking = state.way !== 0;
    // A turn, a stop or a button goes out at once; steps in between are spaced out
    const key = JSON.stringify([whoAmI(), rest.way, rest.near, rest.meets, rest.together, walking ? 0 : place]);
    if (!force && key === sent && !(walking && now - sentAt >= channel.every)) return;
    sent = key; sentAt = now;
    channel.send({ who: whoAmI(), ...state });
  }

  function look() {
    if (ended) return;
    const me = whoAmI();
    const was = partner?.id;
    partner = (me && others.find((o) => (o.who === "nin" || o.who === "emma") && o.who !== me)) || null;
    scene?.walkAs(partner ? me : null);
    if (partner) {
      scene?.hear(partner);
      const before = heardMeets.get(partner.id);
      if (before !== undefined && partner.meets > before) scene?.gather(partner.together);
      heardMeets.set(partner.id, partner.meets);
    }
    if (partner?.id !== was) {
      tell(true);
      greeted = performance.now();
      if (partner) setTimeout(look, 7100);
    }
    // The hello steps aside after a moment so the hearts stay in view
    line.hidden = !others.length || Boolean(partner && performance.now() - greeted > 7000);
    const same = !partner && me && others.some((o) => o.who === me);
    const text = partner ? `${names[partner.who]} is here! You're walking ${names[me]}.`
      : !me ? "Someone is here with you! Who are you?"
      : same ? `You both picked ${names[me]}. Who are you?`
      : "Someone is here with you. They still need to pick who they are.";
    if (words.textContent !== text) words.textContent = text;
    line.querySelector("div").hidden = Boolean(partner) || Boolean(me && !same);
  }

  const stop = channel.listen((list) => {
    const known = new Set(others.map((o) => o.id));
    others = list;
    if (list.some((o) => !known.has(o.id))) tell(true); // newcomers hear from us right away
    look();
  });
  const timer = setInterval(() => tell(false), 60);
  tell(true);

  return {
    picked() { tell(true); look(); },
    stop() {
      clearInterval(timer);
      stop();
      others = []; partner = null; ended = true;
      scene?.walkAs(null);
      line.hidden = true;
    },
  };
}
