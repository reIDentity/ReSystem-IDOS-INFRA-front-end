import Image from "next/image";
import { Container } from "./Container";
import { Reveal } from "./Reveal";

const steps = [
  { n: "01", phase: "Before you buy", title: "Explore and choose", body: "Read what each project does, how it earns and how many shares are left. Pick your blocks (1 block = 1 share)." },
  { n: "02", phase: "Before you buy", title: "Add to cart and pay", body: "Pay with USDT, BNB, ETH or TRX and approve in reID. Nothing moves until you approve." },
  { n: "03", phase: "After you buy", title: "Follow your projects", body: "See your portfolio, the status of each project and the updates from the team in My dashboard." },
  { n: "04", phase: "After you buy", title: "Collect, sell or withdraw", body: "Income starts on 20 February 2027. Claim it, list or sell shares on the marketplace, or withdraw from your wallet." },
];

/** Signed-in Exclusive Seed home: what happens before you buy, and what you can do after. */
const PHASES = [
  { title: "Before you buy", steps: [
    { n: "01", title: "Explore the projects", body: "Read what each project does, how it earns and how many shares are still available." },
    { n: "02", title: "Choose your blocks", body: "Pick a project and how many blocks you want. 1 block = 1 share." },
    { n: "03", title: "Add to cart and pay", body: "Pay with USDT, BNB, ETH or TRX and approve in reID. Nothing moves until you approve." },
  ] },
  { title: "After you buy", steps: [
    { n: "04", title: "Follow your projects", body: "See your portfolio, the status of each project and the updates from the team." },
    { n: "05", title: "Collect your dividends", body: "Income starts on 20 February 2027. Claim it to your wallet whenever you like." },
    { n: "06", title: "Sell, list or withdraw", body: "List or sell shares on the marketplace, or withdraw your funds from your own wallet." },
  ] },
];

export function HowItWorks({ split = false }: { split?: boolean }) {
  if (split) return <HowItWorksSplit />;
  return (
    <section id="how-it-works" className="mt-12 scroll-mt-24">
      <Container>
        <Reveal>
        <div
          className="how-panel relative overflow-hidden rounded-[20px] p-6 text-white sm:p-10"
        >
          <Image src="/images/figma/32-11494-1af7f.png" alt="" fill sizes="(max-width:1352px) 100vw, 1352px" className="how-background object-fill" />
          <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-transparent to-black/85" />
          <Reveal variant="blur" delay={80}>
            <h2 className="relative text-[34px] font-normal tracking-tight sm:text-[44px]">How it works</h2>
          </Reveal>
          <ol className="relative mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <Reveal as="li" key={s.n} delay={150 + i * 130} className="group relative">
                <span className="inline-block rounded-md bg-white px-2.5 py-1 font-display text-[11px] font-bold text-ink transition-colors duration-300 group-hover:bg-brand/15">
                  STEP {s.n}
                </span>
                <em style={{ display: "block", marginTop: 12, fontStyle: "normal", fontSize: 11, fontWeight: 700, letterSpacing: ".08em", textTransform: "uppercase", color: "rgba(255,255,255,.72)" }}>{s.phase}</em>
                <h3 className="mt-5 font-display text-[19px] font-bold">{s.title}</h3>
                <p className="mt-2 max-w-[290px] text-[14px] leading-snug text-white/80">{s.body}</p>
              </Reveal>
            ))}
          </ol>
        </div>
        </Reveal>
      </Container>
    </section>
  );
}

function HowItWorksSplit() {
  return (
    <section id="how-it-works" className="mt-12 scroll-mt-24">
      <Container>
        <div className="es-how">
          <Image src="/images/figma/32-11494-1af7f.png" alt="" fill sizes="(max-width:1352px) 100vw, 1352px" className="es-how-bg" />
          <h2>How it works</h2>
          <div className="es-how-grid">
            {PHASES.map(phase => (
              <div key={phase.title} className="es-how-phase">
                <h3>{phase.title}</h3>
                <ol>
                  {phase.steps.map(s => (
                    <li key={s.n}>
                      <b className="es-how-step">STEP {s.n}</b>
                      <div><strong>{s.title}</strong><p>{s.body}</p></div>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}
