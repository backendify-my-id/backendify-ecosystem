# Style Guide: Monorepo Design System — Shadcn UI Custom Implementation

## Design & Architecture Philosophy
Sistem ini dirancang menggunakan Tailwind CSS dan Shadcn UI yang didistribusikan ke seluruh aplikasi dalam monorepo. Arsitektur harus mengutamakan reusability tanpa mengorbankan fleksibilitas tiap micro-frontend (apps).

Prinsip Utama:
- **Single Source of Truth:** Token warna dan core components dikelola secara terpusat.
- **Pragmatic Customization:** Gunakan varian Tailwind (`cva`) dan `cn()` untuk modifikasi komponen, jangan menulis ulang dari nol.
- **Tree-Shakable:** Komponen harus diisolasi dengan baik agar tidak membengkak saat di-build oleh aplikasi konsumen.
- **Vibe-Coding Friendly:** AI harus menggunakan utility classes Tailwind secara konsisten dan mematuhi batas wilayah *Shared UI* vs *App UI*.

---

## Monorepo Workspace Structure
Struktur workspace wajib mengikuti pola berikut untuk pemisahan komponen:

```text
├── packages/
│   ├── ui/                       # Core Design System (Shared Library)
│   │   ├── src/
│   │   │   ├── components/       # Shadcn primitives (Button, Dialog, dll)
│   │   │   ├── lib/utils.ts      # Fungsi cn() wrapper clsx + tailwind-merge
│   │   │   └── index.ts          # Central export point
│   │   ├── tailwind.config.ts    # Base Tailwind config preset
│   │   └── global.css            # Base CSS Variables (@theme / layers)
└── apps/
    ├── web-dashboard/            # Aplikasi Utama (Consumer 1)
    └── web-analytics/            # Aplikasi Pendukung (Consumer 2)

```

Setiap komponen baru yang bersifat generik wajib masuk ke packages/ui. Komponen yang bersifat spesifik-fitur bisnis diletakkan di masing-masing apps/.

Color System (Tailwind CSS v4 / CSS Variables)
Gunakan CSS Variables berbasis HSL untuk mendukung Dark Mode secara bawaan. Jangan hardcode hex color di dalam komponen.

Light Mode Tokens
CSS
:root {
  --background: 0 0% 100%;
  --foreground: 224 71.4% 4.1%;
  
  --card: 0 0% 100%;
  --card-foreground: 224 71.4% 4.1%;
  
  --primary: 240 5.9% 10%;
  --primary-foreground: 0 0% 98%;
  
  --muted: 220 14.3% 95.9%;
  --muted-foreground: 220 8.9% 46.1%;
  
  --border: 220 13% 91%;
  --radius: 0.5rem;
}
Dark Mode Tokens
CSS
.dark {
  --background: 224 71.4% 4.1%;
  --foreground: 210 20% 98%;
  
  --card: 224 71.4% 4.1%;
  --card-foreground: 210 20% 98%;
  
  --primary: 210 20% 98%;
  --primary-foreground: 240 5.9% 10%;
  
  --muted: 217.2 32.6% 17.5%;
  --muted-foreground: 215 20.2% 65.1%;
  
  --border: 217.2 32.6% 17.5%;
}

Shadcn UI Customization Rules
1. Ekstensi Komponen Menggunakan cva (Class Variance Authority)
Saat membuat atau memodifikasi varian komponen (misal: Button), gunakan cva untuk mendefinisikan props baru. Jangan mengubah file primitif bawaan Shadcn secara destruktif.

Contoh modifikasi varian:

TypeScript
import { cva, type VariantProps } from "class-variance-authority"

const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-input bg-background hover:bg-accent",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3",
        lg: "h-11 rounded-md px-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)
2. Penggabungan Class dengan cn()
Wajib menggunakan fungsi utilitas cn() untuk setiap conditional class atau saat menerima className dari komponen eksternal.

TypeScript
import { cn } from "@/lib/utils"

export function CustomCard({ className, ...props }) {
  return (
    <div className={cn("rounded-lg border bg-card text-card-foreground shadow-sm", className)} {...props} />
  )
}
Multi-Frontend Integration Rules
Ketika menulis kode untuk aplikasi konsumen di dalam apps/:

Jangan menginstal Shadcn langsung di level apps/. Semua instalasi npx shadcn@latest add harus dieksekusi di dalam direktori packages/ui.

Eksport secara Terpusat: Komponen yang sudah dibuat di packages/ui harus dieksport melalui packages/ui/src/index.ts agar bisa di-import oleh apps/ dengan bersih:

TypeScript
// Prosedur import di level apps
import { Button, Card, Dialog } from "@monorepo/ui"
Tailwind Inheritance: Pastikan file tailwind.config.ts di tiap apps/ meng-extend preset dari packages/ui/tailwind.config.ts.

## Design Philosophy

InsightFlow Analytics should feel like a premium enterprise SaaS platform.

The experience should prioritize:

- Clarity over decoration
- Data over visuals
- Readability over creativity
- Consistency over uniqueness
- Efficiency over complexity

Users should feel confident making business decisions while using the product.

The interface should communicate:

- Trust
- Reliability
- Professionalism
- Intelligence
- Simplicity

## Design References

Primary References:

- Linear
- Vercel Dashboard
- Stripe Dashboard
- Metabase

Secondary References:

- Notion
- GitHub
- Arc Browser

Use these references for:

- Layout structure
- Information hierarchy
- Spacing consistency
- Navigation patterns
- Dashboard composition

Do not copy visual designs directly.

Use them as inspiration only.

## Visual Personality

The product should feel:

- Modern
- Clean
- Analytical
- Professional
- Enterprise-ready

Avoid making the product feel:

- Playful
- Consumer-focused
- Gaming-inspired
- Cartoonish
- Experimental

## Color System

### Primary

Indigo

Hex:

#5B5BD6

Usage:

- Primary Buttons
- Active States
- Selected Navigation
- Focus States
- Key Interactions

### Secondary

Violet

Hex:

#7C3AED

Usage:

- Secondary Highlights
- Supporting Visual Elements

### Success

Hex:

#22C55E

Usage:

- Positive Growth
- Successful Actions
- Positive Metrics

### Warning

Hex:

#F59E0B

Usage:

- Alerts
- Attention Required
- Performance Drops

### Danger

Hex:

#EF4444

Usage:

- Negative Trends
- Errors
- Critical Warnings

## Background Colors

Page Background:

#09090B

Surface Background:

#111827

Card Background:

#18181B

Elevated Surface:

#1F2937

Border:

#27272A

## Typography

Font Family:

Inter

Fallback:

- system-ui
- sans-serif

The typography should feel neutral and highly readable.

Avoid:

- Decorative fonts
- Serif fonts
- Experimental fonts

## Typography Hierarchy

Display

Used for:

- Major KPIs
- Hero Metrics

Examples:

- Revenue
- Active Users
- ARR

### Heading

Used for:

- Page Titles
- Section Titles

### Subheading

Used for:

- Card Titles
- Widget Titles

### Body

Used for:

- Tables
- Descriptions
- Labels

### Caption

Used for:

- Metadata
- Helper Text
- Timestamps

## Layout System

Desktop First

Container Width:

1440px

Maximum Content Width:

1600px

Grid:

12 Columns

Spacing System:

8px

Examples:

- 8
- 16
- 24
- 32
- 48
- 64

Avoid random spacing values.

## Border Radius

Buttons:

12px

Cards:

16px

Inputs:

12px

Modals:

20px

Avoid:

- Sharp corners
- Fully rounded pills

## Shadows

Use subtle shadows only.

Cards should rely primarily on:

- Borders
- Surface contrast

Avoid:

- Large blur shadows
- Floating effects

## Navigation

Sidebar Navigation

Behavior:

- Persistent on desktop
- Collapsible on tablet
- Drawer on mobile

Sidebar Width:

280px

Navigation Items:

- Dashboard
- Revenue
- Users
- Product
- Marketing
- Reports
- Team
- Settings

Active state should be highly visible.

## Top Navigation

Contains:

- Global Search
- Notifications
- User Menu
- Theme Toggle

Keep top navigation minimal.

## Cards

Cards are the primary building block.

Each card should contain:

- Title
- Value
- Supporting Context

Optional:

- Trend Indicator
- Chart Preview
- Status Badge

Avoid overcrowding cards.

## KPI Cards

Each KPI card should display:

- Metric Name
- Current Value
- Trend Percentage
- Growth Indicator

Examples:

Revenue

$124,532

+18.4%

↑

Users should understand the metric within 3 seconds.

## Charts

Use charts to support decisions.

Not decoration.

Preferred Charts:

- Line Chart
- Area Chart
- Bar Chart
- Donut Chart

Avoid:

- Radar Charts
- 3D Charts
- Complex Visualizations

## Chart Colors

Chart Palette:

- Indigo
- Violet
- Cyan
- Emerald
- Amber

Maintain consistency across all pages.

## Tables

Tables should support:

- Sorting
- Filtering
- Search
- Pagination

Tables should remain readable even with large datasets.

## Empty States

Every empty state should include:

- Clear explanation
- Helpful action
- Next step

Avoid blank screens.

## Loading States

Use skeleton loaders.

Avoid:

- Spinners for large sections
- Empty flashes

## Forms

Form Design Rules:

- One primary action
- Clear labels
- Clear validation messages

Avoid:

- Placeholder-only labels
- Ambiguous actions

## Data Visualization Rules

Always prioritize:

- Accuracy
- Clarity
- Readability

Never sacrifice understanding for aesthetics.

If a chart is difficult to read:

Prefer a table.

## Responsive Rules

Desktop:

1440px+

Tablet:

768px - 1439px

Mobile:

Below 768px

Mobile should:

- Stack cards vertically
- Collapse sidebar
- Simplify dense layouts

## Accessibility

Requirements:

- Proper contrast ratios
- Keyboard navigation
- Focus states
- Semantic structure

Accessibility is required.

Not optional.

## AI Design Rules

When generating UI:

- Follow this style guide strictly.
- Prioritize consistency.
- Reuse components whenever possible.
- Use spacing from the spacing system.
- Follow color rules exactly.
- Do not invent new visual styles.
- Do not introduce additional accent colors.
- Keep the interface professional.
- Optimize for enterprise users.

## Design Success Criteria

The design is successful when:

- Users can scan important metrics within 10 seconds.
- The dashboard feels production-ready.
- All pages look visually consistent.
- Charts are easy to understand.
- Navigation feels predictable.
- The interface feels comparable to modern SaaS products such as Linear, Stripe Dashboard, and Vercel Analytics.

## Pemetaan Radius & Elevasi (Shadcn Mapping)
Semua komponen wajib menggunakan variabel radius terpusat dari Shadcn UI. Jangan menulis nilai piksel statis.

* **Buttons & Inputs (12px):** Gunakan `rounded-lg` (pastikan `--radius` diatur ke `0.75rem`).
* **Cards (16px):** Gunakan `rounded-xl` (otomatis mengikut skala `--radius` + `0.25rem`).
* **Modals & Dialogs (20px):** Gunakan `rounded-2xl`.

### Aturan Bayangan (Shadows)
Sesuai prinsip "Surface Contrast over Shadows", hindari `shadow-lg` atau `shadow-2xl`.
* **Cards & Surface:** Gunakan `shadow-sm` atau mengandalkan `border border-border`.
* **Popovers & Dropdowns:** Maksimal gunakan `shadow-md`.

## Sistem Warna Grafik (Shadcn Chart Config)
Gunakan komponen `ChartContainer` dari Shadcn UI. Warna grafik didefinisikan melalui `chart-1` sampai `chart-5` di dalam `global.css` menggunakan variabel HSL.

Palet Warna yang Diizinkan:
- `--chart-1`: Indigo (Primary)
- `--chart-2`: Violet (Secondary)
- `--chart-3`: Cyan
- `--chart-4`: Emerald (Success)
- `--chart-5`: Amber (Warning)

Aturan AI: Jika grafik terlalu padat dan sulit dibaca, otomatis ganti atau tawarkan visualisasi dalam bentuk komponen `Table` Shadcn.

## Aturan Sinkronisasi Tema (Multi-Frontend)
Setiap aplikasi di dalam direktori `apps/` wajib mengonsumsi wrapper `ThemeProvider` yang disediakan oleh `packages/ui`.
* Atribut selector tema kegelapan wajib menggunakan kelas `.dark`.
* Komponen global seperti `ThemeToggle` harus diletakkan di `packages/ui` dan sinkron menggunakan mekanisme yang disepakati (misal: Cross-domain cookies, LocalStorage sync, atau URL param jika diperlukan).

## Penanganan Status UI (States)

### Loading State
* Wajib menggunakan komponen `Skeleton` dari Shadcn UI.
* Jangan gunakan spinner memutar (`<Spinner />`) untuk area konten utama atau card besar. Gunakan skeleton yang menyerupai bentuk asli komponen.

### Empty State
* Setiap tabel atau list kosong wajib merender baris/komponen khusus yang berisi:
  1. Deskripsi teks yang jelas mengapa data kosong.
  2. Satu tombol aksi primer (`Button` variant default) untuk memandu langkah pengguna selanjutnya.

## Kriteria Sukses AI (Vibe Coding Constraints)
AI dianggap berhasil mengimplementasikan instruksi saya jika:
1. Kode bersih dari kelas warna statis Tailwind (seperti `text-black` atau `bg-slate-100`). AI wajib menggunakan semantic tokens (`text-foreground`, `bg-muted`).
2. Komponen baru yang dibuat tidak merusak struktur ekspor `packages/ui/src/index.ts`.
3. Menggunakan ikon yang konsisten menggunakan library yang disepakati (misal: `lucide-react`) yang selaras dengan gaya Shadcn UI.