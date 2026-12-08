import { cacheLife } from "next/cache";
import { Container } from "./Container";
import { Logo } from "./Logo";
import { Reveal } from "./Reveal";

const sections = [
  { label: "Where to invest", href: "#where" },
  { label: "Advantages", href: "#advantages" },
  { label: "How it works", href: "#how-it-works" },
  { label: "FAQ", href: "#faq" },
];

// The published policies; only the labels are shown.
const legal = [
  { label: "Privacy", href: "https://resystem.org/privacy-policy" },
  { label: "Terms", href: "https://resystem.org/terms-condition" },
  { label: "Cookies", href: "https://resystem.org/cookie-policy" },
];

async function CopyrightYear() {
  "use cache";
  cacheLife("hours");
  return new Date().getFullYear();
}

export function Footer() {
  return (
    <footer className="mt-4 pb-6">
      <Container>
        <Reveal variant="fade">
          <div className="footer-panel site-footer-panel text-white">
            <div className="footer-top">
              <div className="footer-brand">
                <a href="#" aria-label="Back to top" className="footer-logo-link"><Logo tone="light" label="Exclusive Seed" /></a>
                <p className="footer-tagline">Invest in the ecosystem, not a single business.</p>
              </div>
              <nav aria-label="Footer">
                <ul className="footer-nav">
                  {sections.map((s) => (
                    <li key={s.href}><a href={s.href}>{s.label}</a></li>
                  ))}
                </ul>
              </nav>
            </div>

            <p className="footer-disclaimer">
              Investing in product shares carries risk, including loss of the amount invested. Past or current revenue does not
              guarantee future earnings. Indicative yield is entered by the project operator and is not a guaranteed return. This
              platform currently uses the BNB Smart Chain, Ethereum Sepolia and TRON Nile testnets; INFRA is coming soon.
            </p>

            <div className="footer-bottom">
              <p>© <CopyrightYear /> Desert Tech Cloud Services LLC · Dubai, UAE</p>
              <ul className="footer-legal">
                {legal.map((l) => (
                  <li key={l.label}><a href={l.href}>{l.label}</a></li>
                ))}
              </ul>
            </div>
          </div>
        </Reveal>
      </Container>
    </footer>
  );
}
