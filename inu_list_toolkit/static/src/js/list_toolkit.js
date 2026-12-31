/** @odoo-module **/

import { onMounted, onPatched, onWillUnmount } from "@odoo/owl";
import { patch } from "@web/core/utils/patch";
import { Domain } from "@web/core/domain";
import { session } from "@web/session";
import { ListRenderer } from "@web/views/list/list_renderer";
import { buildFilter, fieldOperators, supportsField } from "./filter_logic";

const MARKER = "inuListToolkitField";
const PREFIX = "inu_list_toolkit_v1";
const sizeOK = () => window.innerWidth >= 768;
const clamp = (n) => Math.max(45, Math.min(900, Number(n)));
const validWidth=(v)=>typeof v==="number" && Number.isFinite(v) && v>=45 && v<=900;
function readPrefs(key) {
    try {
        const raw=JSON.parse(localStorage.getItem(key)) || {};
        return {widths:Object.fromEntries(Object.entries(raw.widths || {}).filter(([k,v])=>/^[A-Za-z_][A-Za-z_0-9]*$/.test(k)&&validWidth(v))),stripe:typeof raw.stripe==="boolean"?raw.stripe:null};
    } catch {return {widths:{},stripe:null};}
}
function writePrefs(key,prefs){try{localStorage.setItem(key,JSON.stringify(prefs));}catch{/* storage disabled */}}
function element(tag, attrs={}, txt=""){
    const el=document.createElement(tag);
    for(const [key,val] of Object.entries(attrs)){
        if(key==="class") el.className=val;
        else el.setAttribute(key,val);
    }
    el.textContent=txt;
    return el;
}
function option(value,label){return element("option",{value},label);}

/* Native HTML dialog gives keyboard focus, Escape cancellation and modal semantics.
   Values are converted to a native Odoo Domain; never concatenate a domain expression. */
function openFilterDialog(renderer,column,field,existing){
    if(renderer.inuModal?.isConnected)renderer.inuModal.close();
    const dialog=element("dialog",{class:"o_inu_list_dialog rounded border shadow","aria-label":"Filter "+column.label});
    renderer.inuModal=dialog;
    const active=document.activeElement;
    const form=element("form",{class:"d-flex flex-column gap-3"});
    const title=element("h5",{class:"mb-0"},"Filter: "+column.label);
    const helper=element("p",{class:"small text-muted mb-0"},"Applies to all matching records, not just this page.");
    const opLabel=element("label",{class:"form-label mb-0",for:"inu_filter_operator"},"Condition");
    const op=element("select",{id:"inu_filter_operator",class:"form-select"});
    for (const [key,label] of fieldOperators(field.type)) op.append(option(key,label));
    const valueLabel=element("label",{class:"form-label mb-0",for:"inu_filter_value"},"Value");
    let value;
    if(field.type==="boolean" || field.type==="selection"){
        value=element("select",{id:"inu_filter_value",class:"form-select"});
        const pairs=field.type==="boolean"?[["true","Yes"],["false","No"]]:field.selection;
        for(const [key,label] of pairs)value.append(option(String(key),String(label)));
    }else{
        value=element("input",{id:"inu_filter_value",class:"form-control",type:field.type==="date"?"date":"text",maxlength:"250",autocomplete:"off"});
        if(["integer","float","monetary"].includes(field.type))value.inputMode="decimal";
    }
    const valueWrap=element("div",{class:"d-flex flex-column gap-1"}); valueWrap.append(valueLabel,value);
    const error=element("p",{class:"text-danger small mb-0",role:"alert"}); error.hidden=true;
    const actions=element("div",{class:"d-flex flex-wrap gap-2 justify-content-end"});
    const cancel=element("button",{type:"button",class:"btn btn-secondary"},"Cancel");
    const clear=element("button",{type:"button",class:"btn btn-outline-secondary"},"Clear column");
    const apply=element("button",{type:"submit",class:"btn btn-primary"},"Apply filter");
    if(!existing)clear.hidden=true;
    actions.append(clear,cancel,apply);
    form.append(title,helper,opLabel,op,valueWrap,error,actions);
    dialog.append(form);
    if(existing?.inuListToolkitOperator){op.value=existing.inuListToolkitOperator;value.value=existing.inuListToolkitRaw ?? "";}
    const updateValue=()=>{const empty=["empty","not_empty"].includes(op.value);valueWrap.hidden=empty;value.disabled=empty;};
    op.addEventListener("change",updateValue); updateValue();
    cancel.addEventListener("click",()=>dialog.close());
    clear.addEventListener("click",()=>{renderer.inuClearColumn(column.name);dialog.close();});
    form.addEventListener("submit",(ev)=>{
        ev.preventDefault();
        try{
            const leaf=buildFilter(column.name,field,op.value,value.value);
            const label=op.options[op.selectedIndex].textContent;
            const printable=value.tagName==="SELECT"?value.options[value.selectedIndex]?.textContent:value.value;
            const description=column.label+" · "+label+(value.disabled?"":": "+printable);
            renderer.inuSetColumn(column.name,leaf,description,op.value,value.value);
            dialog.close();
        }catch(e){error.textContent=e.message;error.hidden=false;value.focus();}
    });
    dialog.addEventListener("keydown",ev=>{if(ev.key==="Escape"){ev.preventDefault();ev.stopPropagation();dialog.close();}},true);
    dialog.addEventListener("close",()=>{dialog.remove();renderer.inuModal=null;if(active?.isConnected)active.focus();},{once:true});
    document.body.append(dialog);
    dialog.showModal();
    (value.disabled?op:value).focus();
}
patch(ListRenderer.prototype,{
    setup(){
        super.setup(...arguments);
        this.inuTimers=[];
        this.inuPrefsKey=[PREFIX,session.db||"",session.uid||"",this.props.list.resModel,this.env.config?.viewId||"",this.env.config?.actionId||""].join(":");
        this.inuPrefs=readPrefs(this.inuPrefsKey);
        this.inuDown=(ev)=>{
            if(!this.inuEligible() || !sizeOK())return;
            const th=ev.target.closest?.(".o_resize")?.closest("th[data-name]");
            if(!th||!this.inuTable()?.contains(th))return;
            this.inuResize={name:th.dataset.name,th,initial:th.getBoundingClientRect().width};
        };
        this.inuUp=()=>{
            if(!this.inuResize)return;
            const {name,th,initial}=this.inuResize;
            this.inuResize=null;
            requestAnimationFrame(()=>{
                if(!th.isConnected||!this.inuEligible())return;
                const measured=th.getBoundingClientRect().width;
                if(Math.abs(measured-initial)<3)return;
                this.inuPrefs.widths[name]=clamp(Math.round(measured));
                writePrefs(this.inuPrefsKey,this.inuPrefs);
            });
        };
        this.inuWindowResize=()=>this.inuRefresh();
        onMounted(()=>{
            if(!this.inuEligible())return;
            document.addEventListener("pointerdown",this.inuDown,true);
            document.addEventListener("pointerup",this.inuUp,true);
            window.addEventListener("resize",this.inuWindowResize);
            this.inuRefresh();
        });
        onPatched(()=>{if(this.inuEligible())this.inuRefresh();});
        onWillUnmount(()=>{
            document.removeEventListener("pointerdown",this.inuDown,true);
            document.removeEventListener("pointerup",this.inuUp,true);
            window.removeEventListener("resize",this.inuWindowResize);
            this.inuTimers.forEach(clearTimeout);
            if(this.inuModal?.isConnected)this.inuModal.close();
        });
    },
    inuTable(){return this.tableRef?.el || (typeof this.tableRef==="function"?this.tableRef():null);},
    inuEligible(){
        const list=this.props?.list, search=this.env?.searchModel;
        return !!list && !!search && !this.props.nestedKeyOptionalFieldsData &&
            list.model?.root===list && search.resModel===list.resModel &&
            typeof search.createNewFilters==="function" && typeof search.getSearchItems==="function";
    },
    inuSupports(column){
        return this.inuEligible() && !this.props.list.isGrouped && column?.type==="field" &&
            column.hasLabel && column.widget!=="handle" && supportsField(this.props.list.fields[column.name]);
    },
    inuItems(name){
        return this.inuEligible()?this.env.searchModel.getSearchItems().filter(i=>i.isActive && !!i[MARKER] && (!name||i[MARKER]===name)):[];
    },
    inuModifyColumn(name, replacement){
        const search=this.env.searchModel;
        const items=this.inuItems(name);
        if(!items.length && !replacement)return;
        // Native SearchModel uses the same notification guard when applying multiple facets.
        const blocked=search.blockNotification;
        search.blockNotification=true;
        try{
            for(const item of items)search.deactivateGroup(item.groupId);
            if(replacement)search.createNewFilters([replacement]);
        }finally{
            search.blockNotification=blocked;
            if(!blocked)search._notify();
        }
    },
    inuClearColumn(name){this.inuModifyColumn(name,null);},
    inuSetColumn(name,leaf,description,operator,raw){
        this.inuModifyColumn(name,{description,domain:new Domain([leaf]).toString(),[MARKER]:name,inuListToolkitOperator:operator,inuListToolkitRaw:raw});
    },
    inuOpenFilter(column){
        if(!this.inuSupports(column))return;
        if(this.props.list.editedRecord)return; // finish native inline editing first
        openFilterDialog(this,column,this.props.list.fields[column.name],this.inuItems(column.name)[0]);
    },
    inuToggleStripe(){
        const table=this.inuTable();if(!table||this.props.list.isGrouped)return;
        this.inuPrefs.stripe=!(this.inuPrefs.stripe ?? table.classList.contains("table-striped"));
        writePrefs(this.inuPrefsKey,this.inuPrefs);this.inuRefresh();
    },
    inuReset(){
        if(!this.inuEligible())return;
        this.inuClearColumn();
        this.inuPrefs={widths:{},stripe:null};
        try{localStorage.removeItem(this.inuPrefsKey);}catch{}
        const table=this.inuTable();if(table){
            table.classList.remove("o_inu_stripe_on","o_inu_stripe_off");
            if(typeof this.columnWidths?.resetWidths==="function")this.columnWidths.resetWidths();
            else if(typeof this.freezeColumnWidths==="function"){this.keepColumnWidths=false;this.freezeColumnWidths();}
            else window.dispatchEvent(new Event("resize"));
        }
        this.inuRefresh();
    },
    inuRefresh(){
        this.inuTimers.forEach(clearTimeout);
        if(!this.inuEligible())return;
        const run=()=>{
            const table=this.inuTable();if(!table||!table.isConnected)return;
            table.classList.toggle("o_inu_stripe_on",!this.props.list.isGrouped&&this.inuPrefs.stripe===true);
            table.classList.toggle("o_inu_stripe_off",!this.props.list.isGrouped&&this.inuPrefs.stripe===false);
            const root=table.parentElement;
            for(const button of root?.querySelectorAll(".o_inu_filter_button")||[]){
                const filtered=this.inuItems(button.dataset.field).length>0;
                button.classList.toggle("o_inu_active",filtered);
                button.setAttribute("aria-pressed",String(filtered));
            }
            if(!sizeOK()||this.props.list.isGrouped||this.props.list.model?.useSampleModel||this.inuResize||this.columnWidths?.resizing)return;
            let delta=0;
            const tableWidth=table.getBoundingClientRect().width;
            for(const th of table.querySelectorAll("thead th[data-name]")){
                const desired=this.inuPrefs.widths[th.dataset.name];
                if(!validWidth(desired))continue;
                const current=th.getBoundingClientRect().width;
                if(Math.abs(current-desired)<2)continue;
                const computed=getComputedStyle(th);
                const borderBox=computed.boxSizing==="border-box";
                const padding=borderBox?0:(parseFloat(computed.paddingLeft)||0)+(parseFloat(computed.paddingRight)||0)+(parseFloat(computed.borderLeftWidth)||0)+(parseFloat(computed.borderRightWidth)||0);
                th.style.width=Math.max(10,desired-padding)+"px";
                th.style.maxWidth="none";
                delta+=desired-current;
            }
            if(Math.abs(delta)>1)table.style.width=Math.max(root.clientWidth,Math.round(tableWidth+delta))+"px";
        };
        this.inuTimers=[setTimeout(run,0),setTimeout(run,260)];
    },
});



