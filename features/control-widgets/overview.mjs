export const controlWidgets = [
    ["companies", "Empresas ativas", null, "small", "metric", "Empresas"],
    ["users", "Usuários cadastrados", null, "small", "metric", "Empresas"],
    ["mrr", "MRR estimado", null, "small", "metric", "Financeiro"],
    ["tickets", "Chamados abertos", null, "small", "metric", "Atendimento"],
    ["growth", "Evolução das empresas", null, "large", "chart", "Empresas"],
    ["plans", "Distribuição dos planos", null, "medium", "chart", "Financeiro"],
    ["recent", "Empresas recentes", null, "large", "list", "Empresas"],
    ["support", "Atividade de suporte", null, "medium", "list", "Atendimento"],
];

export function buildControlOverview(React, createWidgets, catalog) {
    const h = React.createElement;
    const { useHomeWidgets, HomeWidgetEditor, cardTools, spanStyle } =
        createWidgets(React, catalog, [], () => null);
    const css = `
        .control-widget-grid {display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px;align-items:start}
        .control-widget-grid .water-widget-custom-item {grid-column:span var(--water-widget-span);min-width:0}
        .control-widget-grid .control-metric,.control-widget-grid .control-panel {width:100%;min-width:0}
        .control-widget-grid .control-metric {text-align:left}
        .control-widget-grid .control-table-wrap {overflow-x:auto}
        .control-main .water-home-canvas {--primary:#248bde;--border:var(--control-border,var(--border-color,#537392));--background:var(--card,#10263c);--foreground:var(--card-foreground,inherit)}
        .control-main .water-widget-picker,.control-main .water-edit-tools button,.control-main .water-edit-tools select {color:var(--card-foreground,inherit)}
        .control-main .water-widget-editor>div>.water-widget-toolbar {padding:8px}
        @media(max-width:767px){.control-widget-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.control-widget-grid .water-widget-custom-item{grid-column:span var(--water-widget-mobile-span)}}
    `;
    return function ControlOverview({ original }) {
        const preferences = useHomeWidgets(null, "/api/control/home-widgets");
        if (!preferences.ready && !preferences.status) return original;
        const layout = preferences.current;
        const groups = original.props.children;
        const cards = groups.flatMap(group => React.Children.toArray(group.props.children));
        const ids = catalog.map(([id]) => id).filter(id => !layout.hidden.includes(id));
        const saved = Object.keys(layout.sizes ?? {}).filter(id => ids.includes(id));
        const order = saved.length === ids.length ? saved : ids;
        const custom = preferences.editing || layout.sizes !== null || layout.hidden.length > 0;
        return h("div", { className: "water-home-canvas", ...preferences.gestures },
            h("style", null, css),
            h(HomeWidgetEditor, { preferences, allowed: [] }),
            custom ? h("div", { className: "control-widget-grid premium-overview" }, order.map(id => {
                const index = catalog.findIndex(entry => entry[0] === id);
                return h("div", { key: id, "data-widget-id": id,
                    className: "water-widget-custom-item" + (preferences.editing ? " is-editing" : ""),
                    style: spanStyle(layout.sizes?.[id] ?? catalog[index][3]) },
                    preferences.editing && cardTools(id, order, layout, preferences.update),
                    h("div", { inert: preferences.editing ? true : undefined }, cards[index]));
            })) : original);
    };
}

export function patchControlOverview(source, createWidgets) {
    const start = source.indexOf("function Lr({companies:");
    const end = source.indexOf("}var Rr=", start);
    const opening = "return(0,q.jsxs)(`div`,{className:`premium-overview`";
    const body = source.slice(start, end);
    if (start < 0 || end < 0 || body.split(opening).length !== 2 ||
        !body.includes("premium-chart-grid premium-bottom-grid") || !body.endsWith("]})"))
        throw new Error("A estrutura da visão geral do Control mudou.");
    const setup = "const WaterControlOverview=(" + buildControlOverview.toString() +
        ")(K,(" + createWidgets.toString() + ")," + JSON.stringify(controlWidgets) + ");";
    return source.slice(0, start) + setup + body.replace(opening,
        "return(0,q.jsx)(WaterControlOverview,{original:(0,q.jsxs)(`div`,{className:`premium-overview`") +
        "})" + source.slice(end);
}
