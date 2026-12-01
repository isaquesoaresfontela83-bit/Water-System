import { isArchived } from "./archive.mjs";
export function addArchive(source) {
    function replaceOnce(before, after) {
        if (source.split(before).length !== 2) throw Error("Unexpected CRM bundle: " + before);
        source = source.replace(before, () => after);
    }
    replaceOnce("function WaterCrm(", isArchived.toString() + "\nfunction WaterCrm(");
    replaceOnce('const visibleLeads = leads.filter(', 'const [now, setNow] = useState(Date.now); React.useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer); }, []);\n    const visibleLeads = leads.filter(lead => isArchived(lead, now) === (view === "arquivo")).filter(');
    replaceOnce('["lista", "Lista"], ["analise",', '["lista", "Lista"], ["arquivo", "Arquivados"], ["analise",');
    replaceOnce('view === "lista" && /* @__PURE__ */ React.createElement("div", { className: "crm-list" }', '(view === "lista" || view === "arquivo") && /* @__PURE__ */ React.createElement("div", { className: "crm-list" }');
    replaceOnce('className: "record-actions" }, onMove &&', 'className: "record-actions" }, view === "arquivo" && onMove && React.createElement(Button, {type:"button", onClick:()=>onMove(lead,lead.status)}, "Restaurar ao funil"), onMove &&');
    // The attention panel shares the same archive rule as the board.
    replaceOnce('rr,{leads:Fe(s.leads),settings:F', 'rr,{leads:Fe(s.leads).filter(lead=>!isArchived(lead)),settings:F');
    return source;
}
