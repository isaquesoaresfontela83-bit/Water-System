import assert from "node:assert/strict";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { withControlWidgets } from "./worker.mjs";
import { buildControlOverview, controlWidgets } from "./overview.mjs";

test("mantém o layout entre sessões e separa os administradores", async () => {
    const sqlite = new DatabaseSync(":memory:");
    sqlite.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
    const DB = { prepare(sql) { return { bind(...args) {
        return { first: () => sqlite.prepare(sql).get(...args), run: () => sqlite.prepare(sql).run(...args) };
    } }; } };
    const worker = withControlWidgets({ fetch(request) {
        const user = request.headers.get("Cookie");
        return Response.json(user ? { authenticated: true, email: user } : {}, {status: user ? 200 : 401});
    } });
    const origin = "https://control.watersystem.online";
    const call = (user, body, source = origin) => worker.fetch(new Request(origin + "/api/control/home-widgets", {
        method: body ? "POST" : "GET", headers: { Cookie: user, Origin: source, "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
    }), {DB}, {});
    const layout = {hidden:["support"],sizes:{plans:"medium",growth:"large"}};
    assert.equal((await call("")).status,401);
    assert.equal((await call("user-a",layout,"https://other.example")).status,403);
    assert.equal((await call("user-a",{...layout,hidden:["invalid"]})).status,400);
    assert.equal((await call("user-a",layout)).status,200);
    assert.deepEqual(await (await call("user-a")).json(),layout);
    assert.deepEqual(await (await call("user-b")).json(),{hidden:[],sizes:null});
});

test("apresenta os cartões reais na ordem salva com o tamanho escolhido", () => {
    const react = { createElement: (type,props,...children) => ({type,props,children}), Children: {toArray: v => v} };
    const layout = { hidden:controlWidgets.slice(2).map(([id])=>id), sizes:{users:"medium",companies:"large"} };
    const render = buildControlOverview(react, () => ({
        useHomeWidgets: () => ({ready:true,current:layout,editing:true}), HomeWidgetEditor(){},
        spanStyle: size => ({size}), cardTools: id => id
    }), controlWidgets);
    const items = controlWidgets.map(([id])=>id);
    const original = {props:{children:[items.slice(0,4),items.slice(4,6),items.slice(6)].map(children=>({props:{children}}))}};
    const cards=render({original}).children.at(-1).children[0];
    assert.deepEqual(cards.map(c=>c.props["data-widget-id"]),["users","companies"]);
    assert.equal(cards[0].props.style.size,"medium");
    assert.equal(cards[0].children[1].children[0],"users");
});
