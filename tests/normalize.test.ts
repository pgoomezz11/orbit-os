import { describe, expect, it } from "vitest";
import { cityDisplay, displayName, nameKey, normEmail, normPhone, parseAmount, parseConsent, parseDate } from "@/lib/pipeline/normalize";

describe("normEmail", () => {
  it("trims and lowercases", () => expect(normEmail("  Maria.Lopez@EXAMPLE.com ")).toBe("maria.lopez@example.com"));
  it("keeps plus tags and dots (no provider-specific guessing)", () => expect(normEmail("a.b+x@example.org")).toBe("a.b+x@example.org"));
  it("returns null for blank or malformed", () => {
    expect(normEmail("")).toBeNull();
    expect(normEmail("   ")).toBeNull();
    expect(normEmail("maria@")).toBeNull();
    expect(normEmail("no-at-sign.example.com")).toBeNull();
    expect(normEmail(null)).toBeNull();
  });
});

describe("normPhone", () => {
  it.each(["+44 7700 900123", "07700 900123", "0044 7700 900 123", "+447700900123", "(+44) 7700-900-123"])(
    "normalises %s to E.164", (v) => expect(normPhone(v)).toBe("+447700900123"));
  it("rejects anything outside the documented synthetic range", () => {
    expect(normPhone("12345")).toBeNull();
    expect(normPhone("n/a")).toBeNull();
    expect(normPhone("7700 90012")).toBeNull();
    expect(normPhone("+34 600 000 000")).toBeNull();
    expect(normPhone("")).toBeNull();
  });
});

describe("names", () => {
  it("compares without case, accents or extra spaces", () => {
    expect(nameKey("MARÍA  LÓPEZ ")).toBe("maria lopez");
    expect(nameKey("María López")).toBe(nameKey("maria lopez"));
  });
  it("treats a phone typed into the name field as no name", () => expect(nameKey("+44 7700 900123")).toBeNull());
  it("keeps accents for display and fixes all-caps", () => {
    expect(displayName("MARÍA LÓPEZ")).toBe("María López");
    expect(displayName(" Álvaro  Gil ")).toBe("Álvaro Gil");
  });
  it("canonicalises known cities", () => expect(cityDisplay("malaga ")).toBe("Málaga"));
});

describe("parseDate", () => {
  it("parses the documented formats", () => {
    expect(parseDate("04/03/2025", ["dmy"]).value).toBe("2025-03-04");
    expect(parseDate("2025-03-04", ["iso"]).value).toBe("2025-03-04");
    expect(parseDate("2025-03-04T10:15:00Z", ["iso_ts"]).value).toBe("2025-03-04");
  });
  it("rejects ambiguous dd-mm-yyyy instead of guessing", () => expect(parseDate("04-03-2025", ["dmy", "iso"])).toEqual({ value: null, issue: "ambiguous_format" }));
  it("rejects impossible dates", () => expect(parseDate("31/02/2025", ["dmy"]).issue).toBe("invalid"));
  it("rejects formats not allowed for the source", () => expect(parseDate("04/03/2025", ["iso"]).value).toBeNull());
  it("reports missing", () => expect(parseDate("", ["iso"]).issue).toBe("missing"));
});

describe("amount and consent", () => {
  it("parses euro amounts", () => {
    expect(parseAmount("149,00")).toBe(149);
    expect(parseAmount("39.00")).toBe(39);
    expect(parseAmount("N/A")).toBeNull();
    expect(parseAmount("-49")).toBeNull();
  });
  it("never treats blank consent as granted", () => {
    expect(parseConsent("").value).toBe("unknown");
    expect(parseConsent("TRUE").value).toBe("granted");
    expect(parseConsent("withdrawn").value).toBe("withdrawn");
    expect(parseConsent("maybe")).toEqual({ value: "unknown", recognised: false });
  });
});
