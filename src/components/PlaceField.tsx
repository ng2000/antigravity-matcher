"use client";

import { ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { request } from "@/lib/client";
import { CITY_STATE, INDIA_STATES } from "@/lib/constants";
import { Button, Field, SelectField, Sheet, Spinner, TextField, useFieldMessages, type SheetHandle } from "./ui";

/** What the sheet gives back. A place outside India never carries a list id. */
export type PickedPlace =
  | { kind: "listed"; name: string; state: string; label: string; id: number | null }
  /** A town the list lacks. `near` is the nearest town on the list, for a birth place. */
  | { kind: "typed"; name: string; state: string; label: string; near: number | null }
  | { kind: "outside"; name: string; country: string; countryCode: string; label: string }
  | { kind: "unknown" };

interface Row {
  id?: number;
  name: string;
  state: string;
  label: string;
  country?: string;
  countryCode?: string;
}

export interface PlaceOffer {
  label: string;
  place: PickedPlace;
}

const BIG_CITIES = ["Mumbai", "Delhi", "Bengaluru", "Hyderabad", "Chennai", "Kolkata", "Pune", "Ahmedabad"];
const row = "flex min-h-[48px] w-full items-center px-5 py-2 text-left text-[15px] hover:bg-stone-100";
const linkRow = "link flex min-h-[44px] items-center text-left";
/** The sheet sits inside other forms: Enter here must not send them. */
const noSubmit = (e: React.KeyboardEvent) => {
  if (e.key === "Enter") e.preventDefault();
};

/** Town search on GET /api/places, after two letters. `failed` once the search cannot be reached. */
function useSearch(query: string, world: boolean) {
  const [state, setState] = useState<{ rows: Row[]; busy: boolean; failed: boolean; asked: string }>({ rows: [], busy: false, failed: false, asked: "" });
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) {
      setState((s) => ({ ...s, rows: [], busy: false, asked: "" }));
      return;
    }
    let live = true;
    setState((s) => ({ ...s, busy: true }));
    const timer = setTimeout(async () => {
      try {
        const { places } = await request<{ places: Row[] }>(`/api/places?q=${encodeURIComponent(q)}${world ? "&world=1" : ""}`);
        if (live) setState({ rows: world ? places.filter((p) => p.countryCode) : places.filter((p) => p.id), busy: false, failed: false, asked: q });
      } catch {
        if (live) setState({ rows: [], busy: false, failed: true, asked: q });
      }
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q, world]);
  return state;
}

function Results({ found, onPick }: { found: ReturnType<typeof useSearch>; onPick: (row: Row) => void }) {
  return (
    <>
      {found.busy && <p role="status" className="flex items-center gap-2 px-5 py-3 text-sm text-stone-600"><Spinner /><span className="sr-only">Searching</span></p>}
      <ul className="divide-y divide-stone-200">
        {found.rows.map((place) => (
          <li key={`${place.id ?? place.label}`}>
            <button type="button" className={row} onClick={() => onPick(place)}>{place.label}</button>
          </li>
        ))}
      </ul>
    </>
  );
}

type View = "search" | "unlisted" | "outside";

function PlaceSheet({ kind, title, offer, start, onPick, onClose }: { kind: "city" | "birth"; title: string; offer?: PlaceOffer; start: View; onPick: (place: PickedPlace) => void; onClose: (view: View) => void }) {
  const [view, setView] = useState<View>(start);
  const [query, setQuery] = useState("");
  const [town, setTown] = useState("");
  const [state, setState] = useState("");
  const [near, setNear] = useState<Row | null>(null);
  const [country, setCountry] = useState<{ name: string; code: string }>({ name: "", code: "" });
  const [tried, setTried] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const birth = kind === "birth";
  // Closing through the sheet takes its history entry away first, so nothing steps back later.
  const sheet = useRef<SheetHandle>(null);
  const found = useSearch(view === "unlisted" && near ? "" : query, view === "outside");

  // After the sheet has opened: a field inside a closed dialog cannot take focus.
  useEffect(() => {
    searchRef.current?.focus();
  }, [view]);
  const go = (next: View) => {
    setView(next);
    setQuery("");
    setTried(false);
  };
  const pick = (place: PickedPlace) => {
    onPick(place);
    sheet.current?.close();
  };
  const listed = (p: Row) => pick({ kind: "listed", name: p.name, state: p.state, label: p.label, id: p.id ?? null });
  const outsideRow = (p: Row) => pick({ kind: "outside", name: p.name, country: p.country!, countryCode: p.countryCode!, label: p.label.slice(0, 100) });

  const missing = {
    town: tried && !town.trim() ? "Enter the town name." : "",
    state: tried && !birth && !state ? "Select a state." : "",
    country: tried && !country.name.trim() ? "Enter the country." : "",
  };
  function useTyped() {
    setTried(true);
    const name = town.trim();
    if (!name || (!birth && !state)) return;
    const label = near ? `${name}, near ${near.label}`.slice(0, 100) : name;
    pick({ kind: "typed", name, state, label: birth ? label : name, near: near?.id ?? null });
  }
  function useCity() {
    setTried(true);
    const name = query.trim();
    if (!name || !country.name.trim()) return;
    pick({ kind: "outside", name, country: country.name.trim(), countryCode: country.code, label: `${name}, ${country.name.trim()}` });
  }

  const search = (label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(id, aria) => <input ref={searchRef} id={id} {...aria} type="search" autoComplete="off" className="input" value={query} onKeyDown={noSubmit} onChange={(e) => { setQuery(e.target.value); if (country.code) setCountry({ name: "", code: "" }); }} />}
    </Field>
  );
  const broken = <p role="alert" className="text-sm text-rose-700">Search is not working. Type the town below.</p>;
  const links = (
    <div className="flex flex-col items-start gap-1 border-t border-stone-200 px-5 py-3">
      {view !== "search" && <button type="button" className={linkRow} onClick={() => go("search")}>Back to search</button>}
      {view !== "unlisted" && <button type="button" className={linkRow} onClick={() => go("unlisted")}>My town is not listed</button>}
      {view !== "outside" && <button type="button" className={linkRow} onClick={() => go("outside")}>{birth ? "Born outside India" : "Outside India"}</button>}
      {birth && <button type="button" className={linkRow} onClick={() => pick({ kind: "unknown" })}>I do not know the place</button>}
    </div>
  );
  const typedTown = (
    <div className="space-y-4 px-5 pb-4">
      <TextField label="Town or village name" value={town} onChange={setTown} onKeyDown={noSubmit} maxLength={60} error={missing.town} autoComplete="off" />
      {!birth && <SelectField label="State" placeholder="Choose" value={state} options={INDIA_STATES} onChange={setState} error={missing.state} />}
    </div>
  );

  return (
    <Sheet ref={sheet} title={title} full onClose={() => onClose(view)}>
      {view === "search" && (
        <>
          <div className="sticky top-0 z-10 space-y-3 border-b border-stone-200 bg-surface p-4">
            {search(birth ? "Town or city of birth" : "Town or city", "Type the first letters.")}
            {offer && <button type="button" className="btn-secondary" onClick={() => pick(offer.place)}>{offer.label}</button>}
            {!birth && query.trim().length < 2 && (
              <div className="flex flex-wrap gap-2">
                {BIG_CITIES.map((name) => (
                  <button key={name} type="button" className="btn-secondary rounded-full" onClick={() => pick({ kind: "listed", name, state: CITY_STATE[name] ?? name, label: name, id: null })}>{name}</button>
                ))}
              </div>
            )}
          </div>
          {found.failed ? (
            <div className="space-y-4 py-4">
              <div className="px-5">{broken}</div>
              {typedTown}
              <div className="px-5"><Button onClick={useTyped}>Use this town</Button></div>
            </div>
          ) : (
            <Results found={found} onPick={listed} />
          )}
        </>
      )}
      {view === "unlisted" && (
        <div className="space-y-4 py-4">
          {typedTown}
          {birth && (
            <div>
              <div className="px-5">
                {near ? (
                  <p className="text-[15px]">
                    <span className="label">Nearest town on the list</span>
                    {near.label} <button type="button" className="link ml-2 min-h-[44px]" onClick={() => { setNear(null); setQuery(""); }}>Change</button>
                  </p>
                ) : (
                  search("Nearest town on the list")
                )}
                {found.failed && !near && <p role="alert" className="mt-2 text-sm text-rose-700">Search is not working. Type the town below.</p>}
              </div>
              {!near && <Results found={found} onPick={setNear} />}
            </div>
          )}
          <div className="px-5"><Button onClick={useTyped}>Use this town</Button></div>
        </div>
      )}
      {view === "outside" && (
        <div className="space-y-4 py-4">
          <div className="px-5">{search("City")}</div>
          {found.failed && <div className="px-5">{broken}</div>}
          <Results found={found} onPick={birth ? outsideRow : (p) => { setQuery(p.name); setCountry({ name: p.country!, code: p.countryCode! }); }} />
          {(!birth || found.failed) && (
            <div className="space-y-4 px-5">
              <TextField label="Country" value={country.name} onChange={(name) => setCountry({ name, code: "" })} onKeyDown={noSubmit} maxLength={60} error={missing.country} autoComplete="off" />
              <Button onClick={useCity}>Use this city</Button>
            </div>
          )}
        </div>
      )}
      {links}
    </Sheet>
  );
}

/** A field that opens the place search sheet, for the current city and the place of birth. */
export function PlaceField({
  label,
  hint,
  error,
  kind,
  value,
  offer,
  openOutside = false,
  onPick,
  onAbandonOutside,
}: {
  label: string;
  hint?: string;
  error?: string;
  kind: "city" | "birth";
  /** What the field shows: the stored text. */
  value: string;
  offer?: PlaceOffer;
  /** Opens the sheet on "Born outside India" as soon as the field appears. */
  openOutside?: boolean;
  onPick: (place: PickedPlace) => void;
  /** The sheet was closed on the outside-India page with nothing chosen. */
  onAbandonOutside?: () => void;
}) {
  const [open, setOpen] = useState<View | null>(openOutside ? "outside" : null);
  const picked = useRef(false);
  const { id, aria, messages } = useFieldMessages(hint, error);
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <button id={id} type="button" {...aria} aria-haspopup="dialog" className="input flex min-h-[44px] items-center justify-between gap-2 text-left" onClick={() => { picked.current = false; setOpen("search"); }}>
        <span className={value ? "" : "text-stone-500"}>{value || "Choose"}</span>
        <ChevronRight className="h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
      </button>
      {messages}
      {open && (
        <PlaceSheet
          kind={kind}
          title={label}
          offer={offer}
          start={open}
          onPick={(place) => { picked.current = true; onPick(place); }}
          onClose={(view) => {
            if (view === "outside" && !picked.current) onAbandonOutside?.();
            setOpen(null);
          }}
        />
      )}
    </div>
  );
}
