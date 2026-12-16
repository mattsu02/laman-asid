# ParkPass — Design System (MASTER)

Generated with UI UX Pro Max (`--design-system "parking permit campus portal service application"`,
variance 6 / motion 3 / density 5) and adapted to the existing ParkPass brand.
Page files in `pages/` override this file; otherwise this is the source of truth.

## Direction

- **Style:** Accessible & Ethical (education / public service) on a **Minimalism & Swiss** grid
  (product match: *Parking Finder*). Flat surfaces, 1px borders, no decorative shadows,
  one accent colour, clear type hierarchy.
- **Rejected from the raw output:** the "Enterprise Gateway" pattern (sales-led, wrong product) and
  the navy/blue palette (conflicts with the established brand). Glassmorphism was skipped: it
  conflicts with the accessibility style's contrast requirement.

## Colour tokens (CSS variables in `src/styles.css`)

| Role | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F7F7F5` | `#121314` | Page |
| `--surface` | `#FFFFFF` | `#1B1C1F` | Cards, inputs |
| `--surface-2` | `#F0F0EC` | `#24262A` | Subtle fills, table heads |
| `--line` / `--line-strong` | `#E1E1DB` / `#B9BAB3` | `#303237` / `#4A4D54` | Borders |
| `--ink` | `#17181A` | `#F1F1EE` | Text |
| `--muted` | `#55585E` | `#A7AAB0` | Secondary text (≥4.5:1 on surface) |
| `--brand` | `#1F2124` | `#0C0D0E` | Charcoal: header panels, permit QR |
| `--accent` / `--on-accent` | `#F5C518` / `#17181A` | same | Signal yellow: primary CTA, active nav, focus ring. **Never as text on light.** |
| `--go` | `#157347` | `#4CC38A` | Accepted / paid / valid |
| `--stop` | `#B42318` | `#FF7B6E` | Rejected / unpaid / invalid |

Status is never colour alone: every stamp carries a text label and an icon.

## Typography

- **Sans:** Atkinson Hyperlegible Next (variable, 200–800) — headings 750–800, body 400, labels 600.
- **Mono:** Atkinson Hyperlegible Mono — number plates, account numbers, bay codes, counts.
- Body 16–17px, line-height 1.55. Headings `text-wrap: balance`, tight tracking (−0.02em).

## Layout & spacing

- Container `min(74rem, 100% − 2rem)`. Spacing scale 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64.
- Radius: 8px controls, 12px cards, 4px plates. Shadows only on overlays.
- Mobile-first; checked at 390, 768, 1024, 1366. No horizontal scroll.

## Interaction

- Touch targets ≥ 44px. Visible 3px yellow focus ring + 2px offset, ink outline on yellow buttons.
- Transitions 150–200ms ease-out on colour/border only; disabled under `prefers-reduced-motion`.
- Icons: Lucide (SVG), `aria-hidden` when decorative. No emoji or text glyphs as icons.
- Skip-to-content link; forms keep visible labels and inline errors next to the field.
- Multi-step apply form shows a live progress tracker (Driver → Vehicle & dates → Documents).
