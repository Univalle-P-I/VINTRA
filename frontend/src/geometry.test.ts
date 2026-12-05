import { describe, expect, it } from "vitest"
import { parseRouteGeometry } from "./geometry"

const line = [[-77.03, 3.88], [-77.02, 3.89]]

describe("parseRouteGeometry", () => {
  it("convierte un LineString en el MultiLineString del contrato", () => {
    expect(parseRouteGeometry(JSON.stringify({ type: "LineString", coordinates: line }))).toEqual({
      ok: true,
      geometry: { type: "MultiLineString", coordinates: [line] },
    })
  })

  it("acepta MultiLineString, Feature y FeatureCollection de líneas", () => {
    const multi = { type: "MultiLineString", coordinates: [line, line] }
    const feature = { type: "Feature", properties: {}, geometry: multi }
    const collection = { type: "FeatureCollection", features: [feature, { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } }] }

    expect(parseRouteGeometry(JSON.stringify(multi))).toMatchObject({ ok: true, geometry: { coordinates: [line, line] } })
    expect(parseRouteGeometry(JSON.stringify(feature))).toMatchObject({ ok: true })
    expect(parseRouteGeometry(JSON.stringify(collection))).toMatchObject({ ok: true, geometry: { coordinates: [line, line, line] } })
  })

  it("descarta la altitud de cada punto", () => {
    const result = parseRouteGeometry(JSON.stringify({ type: "LineString", coordinates: [[-77.03, 3.88, 12], [-77.02, 3.89, 8]] }))
    expect(result).toMatchObject({ ok: true, geometry: { coordinates: [line] } })
  })

  it.each([
    ["", /pega el trazado/i],
    ["{no es json", /json válido/i],
    [JSON.stringify({ type: "Polygon", coordinates: [] }), /debe contener líneas/i],
    [JSON.stringify({ type: "LineString", coordinates: [[-77, 3]] }), /al menos dos puntos/i],
    [JSON.stringify({ type: "LineString", coordinates: [[3.88, -77.03], [3.89, -95]] }), /fuera de rango/i],
  ])("rechaza entradas inválidas con un mensaje claro (%#)", (text, message) => {
    const result = parseRouteGeometry(text)
    expect(result.ok).toBe(false)
    expect(result.ok === false && result.error).toMatch(message)
  })
})
