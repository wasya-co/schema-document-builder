# JSON Schema Document Builder

A minimal React + Vite application. JavaScript only; no TypeScript.

## Run

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Use

1. Upload a JSON Schema (Draft 2020-12 supported through Ajv), or start with the included example.
2. Add array items and fill in the generated fields.
3. The app validates the document against the schema.
4. Download YAML when the document is valid.

The form generator supports objects, arrays, `oneOf`/`anyOf`, `const`, `enum`, strings, numbers, integers, booleans, required properties, and optional properties. The UI is intentionally compact; complex JSON Schema keywords (for example conditional schemas, `$ref` UI expansion, pattern properties, and dependent schemas) may validate through Ajv but do not yet have specialized editing controls.
