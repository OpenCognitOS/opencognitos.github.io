import{n as e}from"./rolldown-runtime-CNOWq4Kh.js";var t,n=e((()=>{t=`0.22.0`})),r,i=e((()=>{r={"src/lib/checkout/totals.ts":`import { subtotal, type Cart } from './cart'
import { applyCoupon } from './coupons'
import { shippingFor } from './shipping'
import { vatIncluded } from './tax'

export interface Totals {
  net: number
  discount: number
  shipping: number
  vat: number
  total: number
}

export function totals(cart: Cart, country = 'DE'): Totals {
  const net = subtotal(cart)
  const discount = cart.coupon ? applyCoupon(net, cart.coupon) : 0
  const shipping = shippingFor(net - discount, country)
  const total = net - discount + shipping
  return { net, discount, shipping, vat: vatIncluded(total, country), total }
}
`,"src/lib/checkout/shipping.ts":`const RATES: Record<string, number> = { DE: 495, AT: 895, CH: 1490 }
const FREE_FROM = 5000

export function shippingFor(cents: number, country: string): number {
  if (country === 'DE' && cents >= FREE_FROM) return 0
  return RATES[country] ?? 1990
}
`,"src/lib/checkout/tax.ts":`const VAT: Record<string, number> = { DE: 19, AT: 20, CH: 8.1 }

export function vatIncluded(grossCents: number, country: string): number {
  const rate = VAT[country] ?? 0
  return Math.round(grossCents - grossCents / (1 + rate / 100))
}
`,"src/lib/checkout/stripe.ts":`import Stripe from 'stripe'
import { env } from '../env'
import type { Totals } from './totals'

const stripe = new Stripe(env.STRIPE_SECRET_KEY)

export async function createPayment(orderId: string, totals: Totals) {
  return stripe.paymentIntents.create(
    {
      amount: totals.total,
      currency: 'eur',
      automatic_payment_methods: { enabled: true },
      metadata: { orderId },
    },
    { idempotencyKey: orderId },
  )
}
`,"src/lib/auth/session.ts":`import { randomBytes } from 'node:crypto'
import { db } from '../db/client'

const MAX_AGE_DAYS = 30

const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000)
const rotateToken = () => randomBytes(32).toString('base64url')

export async function createSession(userId: string) {
  await db.session.deleteMany({
    where: { userId, createdAt: { lt: daysAgo(MAX_AGE_DAYS) } },
  })
  return db.session.create({ data: { userId, token: rotateToken() } })
}

export async function readSession(token: string) {
  const session = await db.session.findUnique({ where: { token }, include: { user: true } })
  if (!session || session.createdAt < daysAgo(MAX_AGE_DAYS)) return null
  return session
}
`,"src/lib/auth/password.ts":`import { hash, verify } from '@node-rs/argon2'

const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 }

export const hashPassword = (plain: string) => hash(plain, OPTIONS)
export const checkPassword = (stored: string, plain: string) => verify(stored, plain, OPTIONS)
`,"src/lib/auth/middleware.ts":`import { NextResponse, type NextRequest } from 'next/server'
import { readSession } from './session'

export async function requireUser(req: NextRequest) {
  const token = req.cookies.get('session')?.value
  const session = token ? await readSession(token) : null
  if (!session) return NextResponse.redirect(new URL('/login', req.url))
  return session.user
}
`,"src/lib/search/query.ts":`import { db } from '../db/client'
import { expand } from './synonyms'

export async function searchProducts(input: string, limit = 24) {
  const terms = expand(input).join(' | ')
  return db.$queryRaw\`
    SELECT id, name, ts_rank(document, q) AS rank
    FROM products, to_tsquery('german', \${terms}) q
    WHERE document @@ q
    ORDER BY rank DESC
    LIMIT \${limit}\`
}
`,"src/lib/search/synonyms.ts":`const GROUPS = [
  ['jacke', 'mantel', 'parka', 'anorak'],
  ['mütze', 'beanie', 'kappe'],
  ['pullover', 'sweater', 'hoodie'],
  ['stiefel', 'boots'],
]

export function expand(input: string): string[] {
  const words = input.toLowerCase().split(/\\s+/).filter(Boolean)
  return [...new Set(words.flatMap((w) => GROUPS.find((g) => g.includes(w)) ?? [w]))]
}
`,"src/components/CouponField.tsx":`'use client'

import { useState, useTransition } from 'react'
import { Button } from './Button'
import { Input } from './Input'

export function CouponField({ onApply }: { onApply: (code: string) => Promise<string | null> }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()

  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        start(async () => setError(await onApply(code.trim().toUpperCase())))
      }}
    >
      <Input value={code} onChange={setCode} placeholder="NORD10" aria-invalid={!!error} />
      <Button type="submit" disabled={!code || pending}>
        {pending ? '…' : 'OK'}
      </Button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
`,"src/app/api/coupons/route.ts":`import { NextResponse } from 'next/server'
import { findCoupon } from '@/lib/db/coupons'
import { rateLimit } from '@/lib/rate-limit'

export async function POST(req: Request) {
  const { code } = (await req.json()) as { code?: string }
  if (!code) return NextResponse.json({ error: 'missing-code' }, { status: 400 })
  if (!(await rateLimit(req, { max: 10, perMinutes: 1 }))) {
    return NextResponse.json({ error: 'too-many-attempts' }, { status: 429 })
  }

  const coupon = await findCoupon(code)
  if (!coupon) return NextResponse.json({ error: 'unknown-code' }, { status: 404 })
  return NextResponse.json({ coupon })
}
`,"tests/coupons.test.ts":`import { describe, expect, it } from 'vitest'
import { applyCoupon } from '../src/lib/checkout/coupons'

describe('applyCoupon', () => {
  it('takes a percentage and rounds to whole cents', () => {
    expect(applyCoupon(3333, { code: 'NORD10', kind: 'percent', value: 10 })).toBe(333)
  })

  it('never takes more than the cart is worth', () => {
    expect(applyCoupon(400, { code: 'MINUS5', kind: 'fixed', valueCents: 500 })).toBe(400)
  })

  it('needs the minimum order value', () => {
    expect(applyCoupon(1999, { code: 'NORD10', kind: 'percent', value: 10, minCents: 2000 })).toBe(0)
  })
})
`,"tests/cart.test.ts":`import { describe, expect, it } from 'vitest'
import { addLine, subtotal } from '../src/lib/checkout/cart'

const jacket = { id: 'p1', name: 'Parka', priceCents: 12900 }

describe('cart', () => {
  it('adds the same product to one line', () => {
    const cart = addLine(addLine({ lines: [], coupon: null }, jacket), jacket, 2)
    expect(cart.lines).toHaveLength(1)
    expect(subtotal(cart)).toBe(38700)
  })
})
`,"tests/auth.test.ts":`import { describe, expect, it } from 'vitest'
import { createSession, readSession } from '../src/lib/auth/session'

describe('sessions', () => {
  it('gives every sign-in a new token', async () => {
    const a = await createSession('user-1')
    const b = await createSession('user-1')
    expect(a.token).not.toBe(b.token)
  })

  it('does not accept a session older than 30 days', async () => {
    expect(await readSession('expired-token')).toBeNull()
  })
})
`,"scripts/release.sh":`#!/usr/bin/env bash
set -euo pipefail

npm test
npm run build
git tag "v$(node -p "require('./package.json').version")"
git push --tags
`}}));function a(e){if(Math.abs(e-m)<72e5)return e+p;let t=e+Math.round(p/d)*d;return e>m&&t<Date.now()?t+d:t}function o(e){if(/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(e)){let t=Date.parse(e);return h(t)?new Date(a(t)).toISOString():e}if(/^\d{4}-\d\d-\d\d$/.test(e)){let t=Date.parse(e+`T12:00:00`);return h(t)?new Date(t+Math.round(p/d)*d).toISOString().slice(0,10):e}return e}function s(e){if(typeof e==`number`)return h(e)?a(e):e;if(typeof e==`string`)return o(e);if(Array.isArray(e))return e.map(s);if(e&&typeof e==`object`){let t=e;if(`__u8`in t)return Uint8Array.from(atob(t.__u8),e=>e.charCodeAt(0));if(`__date`in t)return new Date(a(t.__date));if(`__undef`in t)return;if(`__map`in t)return new Map(s(t.__map));if(`__set`in t)return new Set(s(t.__set));let n={};for(let[e,r]of Object.entries(t))n[e]=s(r);return n}return e}function c(e,...t){for(let n of v.get(e)??[])n({sender:null},...t)}function ee(e,t){let n=(w.get(e)??400)-1;return t.split(`\r
`).map(e=>{if(e.length<=n)return e;let t=0,r=``;for(let i=0;i<e.length;i++){let a=e[i]===`\x1B`?/^\x1b\[[0-9;?]*[A-Za-z]/.exec(e.slice(i)):null;a?(r+=a[0],i+=a[0].length-1):e[i]===`\r`?(r+=`\r`,t=0):t<n&&(r+=e[i],t++)}return r+`\x1B[0m`}).join(`\r
`)}function te(e,t){let n=w.get(e);w.set(e,t);let r=x.get(e);r&&n!==t&&n!==void 0&&(r.seq++,c(`session:output-batch`,[[e,r.seq,`\x1b[2J\x1b[3J\x1b[H${ee(e,r.text+r.spinner)}`]]))}function ne(e,t){if(e.seq++,t.startsWith(C)&&!t.includes(`
`))e.spinner=t;else{let n=t.lastIndexOf(C);n>0&&!t.slice(n).includes(`
`)?(e.text+=(e.spinner&&!t.startsWith(C)?e.spinner:``)+t.slice(0,n),e.spinner=t.slice(n)):(e.text+=(t.startsWith(C)?``:e.spinner)+t,e.spinner=``)}}function re(e,t,n){let r=x.get(e);r&&(ne(r,t),n.push([e,r.seq,ee(e,t)]))}function l(e,t){let n=[],r=x.get(e);r&&(r.next=r.items.length,r.spin=null),re(e,t,n),T(n)}function ie(e,t,n){if(!t.spin){let e=/\(?(\d+)s/.exec(t.spinner.replace(/\x1b\[[0-9;]*m/g,``));if(!e)return;let n=/↑ ([\d.]+)k/.exec(t.spinner);t.spin={line:t.spinner,second:Number(e[1]),since:Date.now(),tokens:n?Number(n[1]):null}}let r=t.spin,i=r.second+Math.floor((Date.now()-r.since)/1e3),a=r.line.replace(RegExp(`(\\D)${r.second}s`),`$1${i}s`);r.tokens!==null&&(a=a.replace(`↑ ${r.tokens.toFixed(1)}k`,`↑ ${(r.tokens+(i-r.second)*.07).toFixed(1)}k`));let o=e.startsWith(`claude`)?`claude`:e.startsWith(`codex`)?`codex`:`other`,s=E[o];a=a.replace(RegExp(`[${E.claude.join(``)}${E.codex.join(``)}${E.other.join(``)}]`),s[(D+e.length)%s.length]),re(e,a,n)}function ae(){if(document.hidden&&Date.now()-ye<900)return;ye=Date.now();let e=_e(),t=[];D++;for(let[n,r]of x){for(;r.next<r.items.length&&r.items[r.next].t<=e;)re(n,r.items[r.next++].data,t);r.next>=r.items.length&&D%5==0&&r.spinner&&ie(n,r,t)}for(T(t);k<O.length&&O[k][0]<=e;){let[,e,t]=O[k++];u(e,t)}if(k>=O.length&&A.length&&D%24==0){let[,e,t]=A[ve++%A.length];u(e,t)}}function u(e,t){let n=s(t);if(e===`session:guardrail`){let e=n[1]?.holdId;e&&j.set(e,n[0])}c(e,...n)}function oe(){for(let e of O){if(e[0]>b.live.from+f)break;k++,M.has(e[1])&&u(e[1],e[2])}setInterval(ae,33)}function se(e){b=e,S=Date.now(),m=e.t0+e.live.from+f,p=S-m;for(let t of e.invoke)g.set(`${t.ch}\u0000${JSON.stringify(t.args)}`,t.result),_.set(t.ch,t.result);for(let t of e.sync)_.set(`sync:${t.ch}`,t.result);let n=_.get(`settings:get`);n&&(y.settings={...structuredClone(n),appVersion:t});for(let[t,n,r]of e.events)if(n===`session:output-batch`){if(t>e.live.to)continue;for(let[e,,n]of r[0])x.has(e)||x.set(e,{items:[],next:0,text:``,spinner:``,seq:0,spin:null,typed:``}),x.get(e).items.push({t,data:n})}else t>=e.live.from&&t<=e.live.to?(n===`brain:touch`?A:O).push([t,n,r]):t<e.live.from&&M.has(n)&&O.push([t,n,r]);O=[...O,...A].sort((e,t)=>e[0]-t[0]),A=A.filter((e,t)=>t%3==0);for(let t of x.values())for(;t.next<t.items.length&&t.items[t.next].t<=e.live.from+f;)ne(t,t.items[t.next++].data)}function ce(e,t){let n=j.get(e);if(!n)return;j.delete(e),c(`guardrail:resolved`,n,e);let r=x.get(n),i=r?.spinner??``;r&&(r.spin=null),t===`deny`?l(n,`${C}  ${xe}⎿  ${N(`Abgelehnt. Der Push läuft nicht.`,`Denied. The push does not run.`)}${F}\r\n\r\n${I}●${F} ${N(`Verstanden, ich lasse den Branch lokal und mache weiter.`,`Understood, I keep the branch local and carry on.`)}\r\n\r\n${i}`):(l(n,`${C}  ${P}⎿  To github.com:nordlicht/shop.git${F}\r\n`),z(500,()=>l(n,`     ${P}* [new branch]      feature/${N(`gutscheine`,`coupons`)} -> feature/${N(`gutscheine`,`coupons`)}${F}\r\n\r\n${L}●${F} ${N(`Gepusht. Ich mache mit dem Eingabefeld weiter.`,`Pushed. Carrying on with the input field.`)}\r\n\r\n${i}`)))}function le(e,t){V=!1,c(`session:status`,e,B);let n=e=>`${C}${R}✻${F} ${R}${e}…${F} ${P}(3s · ↑ 1.2k tokens · esc to interrupt)${F}`;t?(l(e,`\r\n${L}●${F} ${I}Update${F}(src/lib/auth/session.ts)\r\n  ${P}⎿  ${N(`2 Zeilen hinzugefügt, 1 entfernt`,`2 lines added, 1 removed`)}${F}\r\n\r\n${n(N(`Prüfe die Tests`,`Checking the tests`))}`),z(2600,()=>l(e,`${C}${L}●${F} ${I}Bash${F}(npm test -- auth)\r\n  ${P}⎿${F}  ${L}✓${F} tests/auth.test.ts ${P}(14 tests)${F} 48ms\r\n\r\n`)),z(3800,()=>l(e,`${I}●${F} ${N(`Tokens rotieren jetzt bei jeder Anmeldung, alte Sessions verschwinden nach 30 Tagen.`,`Tokens now rotate on every sign-in, old sessions are gone after 30 days.`)}\r\n\r\n${n(N(`Räume die Middleware auf`,`Tidying up the middleware`))}`))):l(e,`\r\n${I}●${F} ${N(`In Ordnung, die Datei bleibt, wie sie ist. Was soll ich anders machen?`,`All right, the file stays as it is. What should I do differently?`)}\r\n\r\n> `)}function ue(e,t){let n=x.get(e);if(!n||!b)return;if(e===Object.entries(b.live.ids).find(([e])=>/^Auth/.test(e))?.[1]&&V&&n.next>=n.items.length){/^[12yj\r]/i.test(t)?le(e,!0):/^(3|n|\x1b$)/i.test(t)&&le(e,!1);return}if(t===``?n.typed=n.typed.slice(0,-1):(!t.includes(`\x1B`)||t.includes(`\x1B[200~`))&&(n.typed+=t.replace(/\x1b\[20[01]~/g,``)),!/[\r\n]/.test(n.typed))return;let r=n.typed.replace(/[\r\n]+/g,` `).trim();if(n.typed=``,!r)return;let i=n.spinner;n.spin=null,l(e,`${C}${P}>${F} ${r}\r\n\r\n`),z(600,()=>l(e,`${I}●${F} ${N(`Das ist die Demo, hier läuft kein echtes Modell. In der App antwortet an dieser Stelle dein eigener Agent.`,`This is the demo, no real model is running. In the app, your own agent answers here.`)}\r\n\r\n${i}`))}function de(){let e=Z(g.get(`thread:messages\u0000${JSON.stringify([b.thread?.id])}`))??[];if(U.on)return U.run?e.map(e=>e.role===`user`?{...e,text:U.text}:e).slice(0,U.done?void 0:1):[];if(H===`done`||!b.thread)return e;if(H===`new`){H=`running`;let e=b.events.findIndex(([e,t])=>e>=b.thread.from&&t===`thread:event`),t=b.events.filter(([t,n],r)=>r>=e&&t<=b.thread.to&&(n===`thread:event`||n===`plan:changed`||n===`session:status`)),n=t[0]?.[0]??0;for(let[e,r,i]of t)z(1200+(e-n),()=>u(r,i));z(1300+((t.at(-1)?.[0]??n)-n),()=>H=`done`)}return e.filter(e=>e.role===`user`).slice(0,1)}function fe(){if(!b.thread||U.run)return;U.run=!0,c(`session:status`,b.thread.id,B);let e=b.events.filter(([e,t])=>t===`thread:event`&&e>=b.thread.from&&e<=b.thread.to).map(([e,,t])=>[e,t[1]]).filter(([,e])=>e.type!==`session`),t=e.findIndex(([,e])=>e.type===`text_delta`),n=e[0][0],r=e=>(e-n)*.72;for(let[n,i]of e.slice(0,t))z(500+r(n),()=>K(s(i)));let i=`git push -u origin feature/`+N(`gutscheine`,`coupons`);z(500+r(e[t][0])+500,()=>K({type:`approval`,approval:{id:`film-push`,tool:`Bash`,title:i,input:{command:i},command:i,rule:N(`Push zum Remote`,`Push to remote`)}})),G=()=>{let n=e[t][0];for(let[r,i]of e.slice(t))z(700+(r-n),()=>{i.type===`done`&&(U.done=!0),K(s(i)),U.done&&c(`session:status`,b.thread.id,{state:`waiting`,waitingKind:`ready`,question:null,attention:!1})})}}function pe(e,t,n){let r=e.answer.split(` `);r.forEach((i,a)=>z(t+a*(n-t-500)/r.length,()=>c(`thread:event`,e.id,{type:`text_delta`,text:`${i} `},++W))),z(n,()=>{we.add(e.id),c(`thread:event`,e.id,{type:`done`,status:`completed`,error:null},++W),c(`session:status`,e.id,{state:`waiting`,waitingKind:`ready`,question:null,attention:U.view===`flow`})})}function me(e,t){return J().map((n,r)=>({...e,id:n.id,agentId:`thread-${n.cli}`,agentName:n.name,agentType:n.cli,label:n.label,workspaceId:t,firstPrompt:n.ask,startedAt:Date.now()-6e4+r,status:`running`,activity:B}))}function he(){Y=Date.now();for(let e of J())c(`session:status`,e.id,B),e.steps.forEach(([t,n,r,i,a=2300],o)=>{z(t,()=>c(`thread:event`,e.id,{type:`step`,step:{id:`${e.id}-s${o}`,tool:n,input:r,status:`running`}},++W)),z(t+a,()=>c(`thread:event`,e.id,{type:`step_done`,id:`${e.id}-s${o}`,isError:!1,output:i},++W))}),e.end&&pe(e,e.say,e.end);U.view!==`flow`&&z(3700,()=>c(`thread:event`,`film-2`,{type:`approval`,approval:{id:`film-install`,tool:`Bash`,title:`npm install fuse.js`,input:{command:`npm install fuse.js`},command:`npm install fuse.js`,rule:null}},++W))}function ge(e,t){if(Q[e])return Q[e](...t);let n=`${e}\u0000${JSON.stringify(t)}`;return g.has(n)?Z(g.get(n)):_.has(e)?Z(_.get(e)):(location.hash===`#debug`&&console.log(`[demo] not recorded:`,e,JSON.stringify(t).slice(0,120)),null)}var d,f,p,m,h,g,_,v,y,b,x,S,_e,C,w,T,E,D,O,k,A,ve,j,ye,M,be,N,P,F,I,L,xe,R,z,B,V,H,U,Se,W,G,K,q,Ce,J,we,Y,X,Te,Z,Q,$,Ee,De,Oe=e((()=>{n(),i(),d=864e5,f=9e3,p=0,m=0,h=e=>e>16e11&&Math.abs(e-m)<400*d,g=new Map,_=new Map,v=new Map,y={settings:null},x=new Map,S=0,_e=()=>b.live.from+f+(Date.now()-S),C=`\r\x1B[2K`,w=new Map,T=e=>{e.length&&c(`session:output-batch`,e)},E={claude:[`·`,`✢`,`✳`,`∗`,`✻`,`✽`],codex:[`◦`,`•`],other:[`⠋`,`⠙`,`⠹`,`⠸`,`⠼`,`⠴`,`⠦`,`⠧`]},D=0,O=[],k=0,A=[],ve=0,j=new Map,ye=0,M=new Set([`session:telemetry`,`session:status`,`tests:status`,`session:guardrail`]),be=()=>((y.settings?.settings)?.appearance?.language??`en`)!==`de`,N=(e,t)=>be()?t:e,P=`\x1B[2m`,F=`\x1B[0m`,I=`\x1B[1m`,L=`\x1B[38;2;78;186;101m`,xe=`\x1B[38;2;255;107;128m`,R=`\x1B[38;2;215;119;87m`,z=(e,t)=>void setTimeout(t,e),B={state:`working`,waitingKind:null,question:null,attention:!1},V=!0,H=`new`,U={on:!1,run:!1,done:!1,text:``,view:``},Se=e=>void Q[`appearance:set`](e),W=1e3,G=null,K=e=>{b.thread&&c(`thread:event`,b.thread.id,e,++W)},q=(e,t)=>({subagent_type:e,description:t}),Ce=()=>[{id:`film-1`,cli:`claude`,name:`Claude Code`,label:N(`Kasse`,`Checkout`),ask:N(`Baue Gutscheine in die Kasse ein.`,`Add coupons to the checkout.`),answer:N(`Gutscheine gelten jetzt in der Kasse.`,`Coupons now work in the checkout.`),steps:[[600,`Task`,q(`Explore`,N(`Kasse lesen`,`Read the checkout`)),``,3600],[900,`Task`,q(`Explore`,N(`Preise prüfen`,`Check the prices`)),``,4700],[5900,`Edit`,{file_path:`src/lib/coupon.ts`},``,300],[6300,`Task`,q(`general-purpose`,N(`Tests schreiben`,`Write the tests`)),``,3900]],say:10600,end:11400},{id:`film-2`,cli:`codex`,name:`Codex`,label:N(`Suche`,`Search`),ask:N(`Mach die Suche tolerant für Tippfehler.`,`Make the search forgive typos.`),answer:N(`Eingebaut.`,`Done.`),steps:[[1100,`Read`,{file_path:`src/lib/search.ts`},``]],say:7600,end:8200},{id:`film-3`,cli:`claude`,name:`Claude Code`,label:N(`Doku`,`Docs`),ask:N(`Bring die Anleitung auf Stand.`,`Bring the guide up to date.`),answer:N(`Die Anleitung ist aktuell.`,`The guide is up to date.`),steps:[[1500,`Task`,q(`Explore`,N(`Änderungen sammeln`,`Collect the changes`)),``,3300],[1700,`Task`,q(`general-purpose`,N(`Beispiele prüfen`,`Check the examples`)),``,5600]],say:8600,end:9600}],J=()=>U.view===`flow`?Ce():[{id:`film-1`,cli:`claude`,name:`Claude Code`,label:N(`Kasse`,`Checkout`),ask:N(`Baue Gutscheine in die Kasse ein.`,`Add coupons to the checkout.`),answer:N(`Die Rabatt-Logik steht, 12 Tests grün. Das Eingabefeld zeigt Fehler direkt an.`,`The discount logic works, 12 tests pass. The input shows errors in place.`),steps:[[700,`Edit`,{file_path:`src/lib/coupon.ts`},``],[3600,`Bash`,{command:`npm test`},`12 passed`]],say:8800,end:11600},{id:`film-2`,cli:`codex`,name:`Codex`,label:N(`Suche`,`Search`),ask:N(`Mach die Suche tolerant für Tippfehler.`,`Make the search forgive typos.`),answer:N(`Eingebaut. Die Suche findet jetzt auch Wörter mit Tippfehlern.`,`Done. The search now finds words with typos as well.`),steps:[[1100,`Read`,{file_path:`src/lib/search.ts`},``]],say:0,end:0},{id:`film-3`,cli:`kimi`,name:`Kimi Code`,label:`Tests`,ask:N(`Lass die Browser-Tests laufen.`,`Run the browser tests.`),answer:N(`Alle 14 Tests bestanden.`,`All 14 tests pass.`),steps:[[500,`Bash`,{command:`npx playwright test`},`14 passed`]],say:5200,end:6300},{id:`film-4`,cli:`hermes`,name:`Hermes`,label:N(`Doku`,`Docs`),ask:N(`Bring die README auf Stand.`,`Bring the README up to date.`),answer:N(`Die README beschreibt jetzt Installation, Kasse und Suche.`,`The README now covers setup, checkout and search.`),steps:[[900,`Read`,{file_path:`README.md`},``],[3900,`Edit`,{file_path:`README.md`},``]],say:7400,end:9200}],we=new Set,Y=0,X=e=>J().find(t=>t.id===e),Te=e=>[{id:`${e.id}-u`,role:`user`,text:e.ask,steps:[],createdAt:Date.now()-4e3},...we.has(e.id)?[{id:`${e.id}-a`,role:`assistant`,text:e.answer,steps:e.steps.map(([t,n,r,i,a=2300],o)=>({id:`${e.id}-s${o}`,tool:n,input:r,status:`completed`,at:0,output:i,observedAt:Y+t,endedAt:Y+t+a})),createdAt:Date.now()}]:[]],Z=e=>e===void 0?e:s(structuredClone(e)),Q={"plugins:commands":()=>[],"settings:get":()=>Z(y.settings),"settings:set":e=>(y.settings&&(y.settings={...y.settings,settings:{...e,appearance:y.settings.settings.appearance}}),Z(y.settings)),"appearance:set":e=>{let t=y.settings?.settings;return t?(t.appearance={...t.appearance,...e},c(`appearance:changed`,Z(t.appearance)),Z(t.appearance)):null},"session:attach-buffer":e=>{let t=x.get(e);return t?{chunks:[{seq:t.seq,data:ee(e,t.text+t.spinner)}]}:{chunks:[]}},"session:resize":(e,t)=>te(e,Number(t)),"session:input":(e,t)=>ue(e,String(t)),"guardrail:resolve":(e,t)=>ce(e,String(t)),"thread:messages":e=>X(e)?Te(X(e)):b.thread&&e===b.thread.id?de():Z(g.get(`thread:messages\u0000${JSON.stringify([e])}`))??[],"thread:live":()=>({seq:0,running:null}),"thread:usage":e=>U.on&&!U.done?null:Z(g.get(`thread:usage\u0000${JSON.stringify([e])}`))??null,"thread:send":(e,t)=>{if(U.on)return U.text=String(t),fe();let n=N(`Das ist die Demo, hier läuft kein echtes Modell. In der App antwortet an dieser Stelle dein eigener Agent.`,`This is the demo, no real model is running. In the app, your own agent answers here.`).split(` `);n.forEach((t,n)=>z(700+n*45,()=>c(`thread:event`,e,{type:`text_delta`,text:t+` `},++W))),z(900+n.length*45,()=>c(`thread:event`,e,{type:`done`,status:`completed`,error:null},++W))},"thread:decide":(e,t,n)=>{if(t===`film-install`)return c(`thread:event`,`film-2`,{type:`approval_done`,id:`film-install`,allowed:n!==`deny`},++W),pe(X(`film-2`),1500,4600);t===`film-push`&&(K({type:`approval_done`,id:`film-push`,allowed:n!==`deny`}),G?.(),G=null)},"editor:read":(e,t,n)=>{let i=Object.keys(r).find(e=>e===n);if(i)return{ok:!0,text:r[i],mtimeMs:S};let a=g.get(`editor:read\u0000${JSON.stringify([e,t,n])}`);return a?Z(a):{ok:!0,text:`// ${String(n)}\n// ${N(`Diese Datei gehört nicht zur Demo.`,`This file is not part of the demo.`)}\n`,mtimeMs:S}},"editor:mtime":()=>S,"lineage:get":()=>U.view===`flow`?{parents:Object.fromEntries(Ce().map(e=>[e.id,{kind:`orchestrator`,chatId:`film-chat`,label:`Version 2.0`,started:!0}])),subagents:{}}:Z(g.get(`lineage:get\0[]`))??{parents:{},subagents:{}},"flow:report":e=>Object.fromEntries(e.map(e=>[e,{source:`none`,usage:null,tools:[],subs:{},events:[]}])),"ports:check":()=>[],"window:is-maximized":()=>!0,"dialog:select-directory":()=>null,"shell:open-external":e=>(typeof e==`string`&&/^https:\/\//.test(e)&&window.open(e,`_blank`,`noopener`),!0)},$={invoke:(e,...t)=>Promise.resolve(ge(e,t)),send:(e,...t)=>{Q[e]&&Q[e](...t)},sendSync:e=>e===`app:platform-info`?{os:`linux`,frame:null,windowsPty:null}:Z(_.get(`sync:${e}`)??null),on:(e,t)=>(v.has(e)||v.set(e,new Set),v.get(e).add(t),$),once:(e,t)=>{let n=(...r)=>{$.removeListener(e,n),t(...r)};return $.on(e,n)},removeListener:(e,t)=>(v.get(e)?.delete(t),$),removeAllListeners:e=>(v.delete(e),$)},Ee={exposeInMainWorld:(e,t)=>{window[e]=t}},De={getPathForFile:()=>``}}));export{$ as a,oe as c,Oe as i,Se as l,U as n,se as o,me as r,he as s,Ee as t,De as u};