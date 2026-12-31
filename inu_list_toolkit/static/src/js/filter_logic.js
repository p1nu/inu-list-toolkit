/** @odoo-module **/

const types = new Set(["char", "text", "integer", "float", "monetary", "boolean", "date", "selection"]);
export function supportsField(field) {
    return !!field && types.has(field.type) && field.searchable !== false &&
        (field.type !== "selection" || (Array.isArray(field.selection) && field.selection.length > 0));
}
export function fieldOperators(type) {
    if (["char","text"].includes(type)) return [["ilike","Contains"],["=","Is exactly"],["not ilike","Does not contain"],["empty","Is empty"],["not_empty","Is not empty"]];
    if (["integer","float","monetary","date"].includes(type)) return [["=","Equals"],["!=","Does not equal"],[">","Greater than"],[">=","At least"],["<","Less than"],["<=","At most"]];
    return [["=","Is"],["!=","Is not"]];
}
export function buildFilter(fieldName, field, operator, raw) {
    if (!supportsField(field) || !/^[A-Za-z_][A-Za-z_0-9]*$/.test(fieldName) || !fieldOperators(field.type).some(([op])=>op===operator)) throw Error("This column or operator is not supported.");
    if (operator==="empty" || operator==="not_empty") return [fieldName,operator==="empty"?"=":"!=",false];
    let value=raw;
    if (field.type==="boolean") {
        if (!["true","false"].includes(raw)) throw Error("Choose Yes or No.");
        value=raw==="true";
    } else if (field.type==="selection") {
        const pair=field.selection.find(([key])=>String(key)===raw);
        if (!pair) throw Error("Choose a valid option.");
        value=pair[0];
    } else if (["integer","float","monetary"].includes(field.type)) {
        if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) throw Error("Enter a number using a decimal point.");
        value=Number(raw);
        if (!Number.isFinite(value) || (field.type==="integer" && !Number.isSafeInteger(value))) throw Error("Enter a valid number.");
    } else if (field.type==="date") {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw Error("Choose a valid date.");
        const date=new Date(raw+"T00:00:00Z");
        if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==raw) throw Error("Choose a valid date.");
    } else if (!raw || raw.length>250) {
        throw Error("Enter 1–250 characters.");
    }
    return [fieldName,operator,value];
}
