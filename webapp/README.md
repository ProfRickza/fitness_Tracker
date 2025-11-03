# Gym Notebook Web App

This directory hosts a Vite-powered React application that implements a personal gym notebook MVP.

## Scripts

- `npm run dev` – start the development server.
- `npm run build` – generate a production build.
- `npm run preview` – preview the production build locally.

## Project structure

```
webapp/
├── index.html
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── tsconfig.json
├── tsconfig.node.json
├── vite.config.ts
└── src/
    ├── App.tsx
    ├── index.css
    ├── main.tsx
    ├── lib/
    │   └── utils.ts
    └── components/
        └── ui/
            ├── badge.tsx
            ├── button.tsx
            ├── card.tsx
            ├── dialog.tsx
            ├── input.tsx
            ├── label.tsx
            ├── switch.tsx
            ├── tabs.tsx
            └── textarea.tsx
```

Tailwind CSS powers the utility-first styling, while the minimal component library under `src/components/ui` keeps frequently used primitives consistent.
