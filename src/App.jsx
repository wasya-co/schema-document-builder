import React, { useMemo, useState } from "react"
import Ajv2020 from "ajv/dist/2020.js"
import addFormats from "ajv-formats"
import yaml from "js-yaml"

const exampleSchema = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "Document",
  "type": "array",
  "items": {
    "oneOf": [
      {
        "type": "object",
        "properties": {
          "type": { "const": "layout_block" },
          "info": { "type": "string" }
        },
        "required": ["type", "info"],
        "additionalProperties": false
      },
      {
        "type": "object",
        "properties": {
          "type": { "const": "basic" },
          "info": { "type": "string" },
          "fields": {
            "type": "object",
            "properties": {
              "body": {
                "type": "object",
                "properties": {
                  "format": { "type": "string" },
                  "value": { "type": "string" }
                },
                "required": ["format", "value"],
                "additionalProperties": false
              }
            },
            "required": ["body"],
            "additionalProperties": false
          }
        },
        "required": ["type", "info", "fields"],
        "additionalProperties": false
      }
    ]
  }
}

function defaultFor(schema = {}) {
  if (schema.const !== undefined) return schema.const
  if (schema.default !== undefined) return schema.default
  if (schema.enum?.length) return schema.enum[0]
  if (schema.oneOf?.length) return defaultFor(schema.oneOf[0])
  if (schema.anyOf?.length) return defaultFor(schema.anyOf[0])
  if (schema.type === "object" || schema.properties) {
    const value = {}
    for (const key of schema.required || []) {
      if (schema.properties?.[key]) value[key] = defaultFor(schema.properties[key])
    }
    return value
  }
  if (schema.type === "array") return []
  if (schema.type === "boolean") return false
  if (schema.type === "number" || schema.type === "integer") return schema.minimum ?? 0
  return ""
}

function branchLabel(schema, index) {
  const constValue = schema?.properties?.type?.const
  if (constValue !== undefined) return constValue
  return schema.title || `Option ${index + 1}`
}

function Field({ schema = {}, value, onChange, name, path = "" }) {
  const label = name || "Value"
  const id = `field-${path.replace(/[^a-zA-Z0-9_-]/g, "-") || "root"}`

  if (schema.const !== undefined) {
    return <div className="field"><label>{label}</label><div className="fixed-value">{String(schema.const)}</div></div>
  }

  if (schema.oneOf || schema.anyOf) {
    const choices = schema.oneOf || schema.anyOf
    const currentIndex = Math.max(0, choices.findIndex(s => {
      const discriminator = s.properties?.type?.const
      return discriminator !== undefined && discriminator === value?.type
    }))
    return <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={currentIndex} onChange={e => onChange(defaultFor(choices[Number(e.target.value)]))}>
        {choices.map((choice, i) => <option value={i} key={i}>{branchLabel(choice, i)}</option>)}
      </select>
      <div className="nested"><Field schema={choices[currentIndex]} value={value ?? defaultFor(choices[currentIndex])} onChange={onChange} name={branchLabel(choices[currentIndex], currentIndex)} path={`${path}.choice`} /></div>
    </div>
  }

  if (schema.type === "object" || schema.properties) {
    const objectValue = value && typeof value === "object" && !Array.isArray(value) ? value : {}
    const properties = schema.properties || {}
    const keys = Object.keys(properties)
    return <fieldset className="object-field">
      <legend>{label}</legend>
      {keys.map(key => {
        const childSchema = properties[key]
        const present = Object.prototype.hasOwnProperty.call(objectValue, key)
        if (!present && !(schema.required || []).includes(key)) return <div className="optional-row" key={key}>
          <span>{key} <small>(optional)</small></span>
          <button type="button" className="small" onClick={() => onChange({ ...objectValue, [key]: defaultFor(childSchema) })}>Add</button>
        </div>
        return <Field key={key} schema={childSchema} value={objectValue[key] ?? (childSchema.type === "boolean" ? false : undefined)} name={key} path={`${path}.${key}`} onChange={next => onChange({ ...objectValue, [key]: next })} />
      })}
      {schema.additionalProperties === true && <p className="hint">Additional properties are allowed by this schema but are not edited by this form.</p>}
    </fieldset>
  }

  if (schema.type === "array") {
    const arrayValue = Array.isArray(value) ? value : []
    return <fieldset className="object-field">
      <legend>{label}</legend>
      {arrayValue.map((item, index) => <div className="array-item" key={index}>
        <div className="array-heading"><strong>Item {index + 1}</strong><button type="button" className="danger small" onClick={() => onChange(arrayValue.filter((_, i) => i !== index))}>Remove</button></div>
        <Field schema={schema.items || {}} value={item} name={`Item ${index + 1}`} path={`${path}.${index}`} onChange={next => onChange(arrayValue.map((v, i) => i === index ? next : v))} />
      </div>)}
      <button type="button" onClick={() => onChange([...arrayValue, defaultFor(schema.items || {})])}>Add item</button>
    </fieldset>
  }

  if (schema.enum) return <div className="field">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value ?? schema.enum[0]} onChange={e => onChange(schema.enum.find(v => String(v) === e.target.value))}>
      {schema.enum.map((option, i) => <option key={i} value={option}>{String(option)}</option>)}
    </select>
  </div>

  if (schema.type === "boolean") return <div className="field checkbox-field">
    <label><input type="checkbox" checked={Boolean(value)} onChange={e => onChange(e.target.checked)} /> {label}</label>
  </div>

  const numeric = schema.type === "number" || schema.type === "integer"
  const multiline = schema.format === "textarea" || (schema.type === "string" && (schema.maxLength > 180 || name === "value"))
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    {multiline
      ? <textarea id={id} value={value ?? ""} required={(schema.required || []).includes(name)} rows={5} onChange={e => onChange(e.target.value)} />
      : <input id={id} type={numeric ? "number" : "text"} value={value ?? ""} min={schema.minimum} max={schema.maximum} onChange={e => onChange(numeric ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} />}
    {schema.description && <small className="hint">{schema.description}</small>}
  </div>
}

export default function App() {
  const [schema, setSchema] = useState(exampleSchema)
  const [schemaText, setSchemaText] = useState(JSON.stringify(exampleSchema, null, 2))
  const [document, setDocument] = useState([])
  const [schemaError, setSchemaError] = useState("")
  const [showSchema, setShowSchema] = useState(false)

  const validation = useMemo(() => {
    if (!schema) return { valid: false, errors: [] }
    try {
      const ajv = new Ajv2020({ allErrors: true, strict: false })
      addFormats(ajv)
      const validate = ajv.compile(schema)
      const valid = validate(document)
      return { valid, errors: validate.errors || [] }
    } catch (error) {
      return { valid: false, errors: [{ message: `Schema error: ${error.message}` }] }
    }
  }, [schema, document])

  function loadSchema(text) {
    try {
      const parsed = JSON.parse(text)
      if (!parsed || typeof parsed !== "object") throw new Error("Schema must be a JSON object.")
      setSchema(parsed)
      setSchemaText(JSON.stringify(parsed, null, 2))
      setDocument(defaultFor(parsed))
      setSchemaError("")
    } catch (error) {
      setSchemaError(error.message)
    }
  }

  function updateSchemaText(text) {
    setSchemaText(text)
    try {
      const parsed = JSON.parse(text)
      const ajv = new Ajv2020({ strict: false })
      ajv.compile(parsed)
      setSchema(parsed)
      setSchemaError("")
      setDocument(current => {
        try {
          const validate = ajv.compile(parsed)
          return validate(current) ? current : defaultFor(parsed)
        } catch { return defaultFor(parsed) }
      })
    } catch (error) {
      setSchemaError(error.message)
    }
  }

  function uploadSchema(event) {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => loadSchema(String(reader.result))
    reader.readAsText(file)
    event.target.value = ""
  }

  function download() {
    const blob = new Blob([yaml.dump(document, { noRefs: true, lineWidth: -1, noCompatMode: true })], { type: "text/yaml;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = Object.assign(window.document.createElement("a"), { href: url, download: "document.yml" })
    link.click()
    URL.revokeObjectURL(url)
  }

  return <main className="app">
    <header><div><p className="eyebrow">JSON SCHEMA</p><h1>Document builder</h1><p className="subtitle">Build a YAML document from a JSON Schema.</p></div>
      <button className="secondary" onClick={() => setShowSchema(v => !v)}>{showSchema ? "Hide schema" : "Edit schema"}</button>
    </header>

    <section className="panel schema-upload">
      <div><h2>Schema</h2><p>Upload a JSON Schema file, or use the included example.</p></div>
      <label className="file-button">Upload schema<input type="file" accept=".json,application/json" onChange={uploadSchema} /></label>
      {schemaError && <p className="error">{schemaError}</p>}
    </section>

    {showSchema && <section className="panel">
      <h2>JSON Schema source</h2>
      <textarea className="schema-editor" spellCheck="false" value={schemaText} onChange={e => updateSchemaText(e.target.value)} />
      <p className="hint">The editor applies valid JSON changes immediately. Invalid or incomplete JSON is not applied.</p>
    </section>}

    <section className="panel builder">
      <div className="section-heading"><div><h2>Document content</h2><p>Add and edit entries. Fields are generated from the schema.</p></div>
        <span className={validation.valid ? "status good" : "status bad"}>{validation.valid ? "Valid document" : "Not valid yet"}</span>
      </div>
      <Field schema={schema} value={document} onChange={setDocument} name={schema.title || "Document"} path="document" />
      {!validation.valid && validation.errors.length > 0 && <div className="validation"><strong>Validation</strong><ul>{validation.errors.map((error, i) => <li key={i}>{error.instancePath || "/"}: {error.message}</li>)}</ul></div>}
      <div className="actions"><button onClick={download} disabled={!validation.valid}>Download YAML</button><button className="secondary" onClick={() => setDocument(defaultFor(schema))}>Reset document</button></div>
      <p className="hint">Download is enabled only when the document passes JSON Schema validation.</p>
    </section>
  </main>
}
