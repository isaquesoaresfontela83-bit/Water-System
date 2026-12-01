function WaterCrm(React, leadStages, Badge, daysFromToday, money, Clock3, Button, ChevronRight, DeleteButton, Empty){const {useState}=React; return function Crm({ leads, onSelect, onEdit, onMove, onDelete }) {
    const [view, setView] = useState("kanban");
    const [stageFilter, setStageFilter] = useState("");
    const [priority, setPriority] = useState("");
    const [query, setQuery] = useState("");
    const [source, setSource] = useState("");
    const [situation, setSituation] = useState("");
    const outcome = lead => ["ganho", "perdido"].includes(lead.status) ? lead.status : "aberto";
    const sources = [...new Set(leads.map(lead => lead.source).filter(Boolean))].sort();
    const search = query.trim().toLocaleLowerCase("pt-BR");
    const withoutAction = lead => !["ganho", "perdido"].includes(lead.status) && !lead.nextAction?.trim();
    const visibleLeads = leads.filter(lead =>
        (!source || lead.source === source) && (!situation || outcome(lead) === situation) && (!stageFilter || lead.status === stageFilter) && (!priority || withoutAction(lead)) &&
        (!search || [lead.name, lead.interest, lead.source, lead.nextAction].some(value => String(value ?? "").toLocaleLowerCase("pt-BR").includes(search)))
    );
    const stages = leadStages
        .filter(stage => !stageFilter || stage.id === stageFilter)
        .map(stage => {
            const cards = visibleLeads.filter(lead => lead.status === stage.id);
            return { ...stage, cards, total: cards.reduce((sum, lead) => sum + (Number(lead.estimatedValueCents) || 0), 0) };
        });
    const total = status => visibleLeads.filter(lead => outcome(lead) === status).reduce((sum,lead)=>sum+(Number(lead.estimatedValueCents)||0),0);
    const renderCard = (lead) => {
        const stageIndex = leadStages.findIndex(stage => stage.id === lead.status);
        return <article className="lead-card" key={lead.id}>
            <button className="lead-main" onClick={() => onSelect(lead)}>
                <div className="lead-source"><Badge variant="outline">{lead.source || "Origem não informada"}</Badge>{!["ganho", "perdido"].includes(lead.status) && daysFromToday(lead.createdAt) <= -3 && <Badge variant="destructive">Parado</Badge>}</div>
                <h3>{lead.name}</h3><p>{lead.interest}</p><strong>{money(lead.estimatedValueCents)}</strong>
                {view === "lista" && <span>{leadStages[stageIndex]?.label ?? "Etapa não informada"}</span>}
                <span><Clock3 />{lead.nextAction || "Próxima ação não definida"}</span>
            </button>
            <div className="record-actions">{onMove && <select aria-label={`Mover ${lead.name} para etapa`} value={lead.status} onChange={event => onMove(lead, event.target.value)}>{leadStages.map(stage => <option key={stage.id} value={stage.id}>{stage.label}</option>)}</select>}{onEdit && <Button type="button" variant="outline" size="sm" onClick={() => onEdit(lead)}>Editar</Button>}{onDelete && <DeleteButton label={`o lead de ${lead.name}`} onDelete={() => onDelete("leads", lead)}/>}</div>
        </article>;
    };
    return <section className="crm-workspace" aria-label="Funil comercial">
        {CRM_STYLE}<style>{layoutCss}</style>
        <header className="pipeline-heading"><div><small>COMERCIAL · PIPELINE DE VENDAS</small><h1>CRM <span>Funil de vendas</span></h1><p>Acompanhe cada oportunidade até o fechamento.</p></div>
                    <div className="crm-views" role="group" aria-label="Visualização do CRM">
                {[["kanban", "Kanban"], ["lista", "Lista"], ["analise", "Análise"]].map(([key, label]) =>
                    <Button key={key} type="button" size="sm" variant={view === key ? "default" : "outline"} aria-pressed={view === key} onClick={() => setView(key)}>{label}</Button>
                )}
            </div>
<button className="pipeline-new" onClick={() => document.querySelector('.workspace-intro button:last-of-type')?.click()}>＋ Novo negócio</button></header>
        <section className="pipeline-filter">        <div className="crm-filter-strip" role="group" aria-label="Prioridade comercial">
            <input className="crm-search" type="search" aria-label="Buscar no funil" placeholder="Buscar contato ou negócio" value={query} onChange={event => setQuery(event.target.value)} />
            <button type="button" aria-pressed={!priority} onClick={() => setPriority("")}>Todos os negócios</button>
            <button type="button" aria-pressed={Boolean(priority)} onClick={() => setPriority("acao")}>Sem próxima ação</button>
</div>        <details className="crm-more"><summary>Mais filtros</summary><div className="crm-toolbar">
            <label>Etapa             <select aria-label="Filtrar por etapa" value={stageFilter} onChange={event => setStageFilter(event.target.value)}>
                <option value="">Todas as etapas</option>
                {leadStages.map(stage => <option key={stage.id} value={stage.id}>{stage.label}</option>)}
            </select>
</label><label>Origem <select value={source} onChange={e => setSource(e.target.value)}><option value="">Todas</option>{sources.map(s => <option key={s}>{s}</option>)}</select></label>
            <label>Situação <select value={situation} onChange={e => setSituation(e.target.value)}><option value="">Todas</option><option value="aberto">Aberto</option><option value="ganho">Ganho</option><option value="perdido">Perdido</option></select></label>
        </div></details>

        <footer aria-live="polite">{visibleLeads.length} negócios filtrados</footer></section>
        <div className="pipeline-metrics">{[["Pipeline total",money(total("aberto"))],["Ganhos",money(total("ganho"))],["Perdidos",money(total("perdido"))],["Negócios",visibleLeads.length]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
        {stages.some(stage=>stage.cards.length>0) && <div className="pipeline-bars">{stages.filter(stage=>stage.cards.length).map(stage=><div key={stage.id}><span>{stage.label}</span><meter min="0" max={Math.max(1,...stages.map(s=>s.total))} value={stage.total}/><span>{money(stage.total)}</span><small>{stage.cards.length}×</small></div>)}</div>}
        {view === "kanban" && <div className="crm-board" style={{ "--crm-columns": stages.length }}>
            {stages.map(stage => <section className="crm-lane" key={stage.id}>
                <header><div><i className={`lead-dot lead-${stage.id}`}/><h2>{stage.label}</h2><Badge variant="secondary">{stage.cards.length}</Badge></div><small>{money(stage.total)}</small></header>
                <div>{stage.cards.map(renderCard)}{!stage.cards.length && <Empty>Sem negócios nesta etapa.</Empty>}</div>
            </section>)}
        </div>}
        {view === "lista" && <div className="crm-list">
            {visibleLeads.length ? visibleLeads.map(renderCard) : <Empty>Nenhum negócio encontrado.</Empty>}
        </div>}
        {view === "analise" && <div className="crm-analysis">
            {stages.map(stage => <section className="crm-lane" key={stage.id}>
                <header><div><i className={`lead-dot lead-${stage.id}`}/><h2>{stage.label}</h2></div>
                <p>{stage.cards.length} {stage.cards.length === 1 ? "negócio" : "negócios"} · {money(stage.total)}</p></header>
            </section>)}
        </div>}
    </section>;
}
}