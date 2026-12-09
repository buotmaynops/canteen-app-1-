// src/pages/AdminMenu.jsx
// Admin-only page: add, edit, and delete menu items.
//
// ASSUMPTIONS (change if yours differ):
//  - Supabase client is exported as supabase from "../lib/supabase"
//  - Tables: stalls(id, name), menu_items(id, stall_id, name, category, price, stock, is_available)
//  - profiles(id, role) where role = 'admin' | 'user'
//  - RLS policies from the SQL step already allow admins to insert/update/delete menu_items

import { useEffect, useState, useCallback } from "react";
import { supabase } from "../lib/supabase";

const CATEGORIES = ["Snacks", "Meals", "Drinks"];
const EMPTY_FORM = { stall_id: "", name: "", category: "Snacks", price: "", stock: "" };

export default function AdminMenu() {
  const [isAdmin, setIsAdmin] = useState(null); // null = still checking
  const [stalls, setStalls] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState(null); // { type: "ok" | "error", text }
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState({});
  const [search, setSearch] = useState("");

  const notify = (type, text) => setMessage({ type, text });

  const load = useCallback(async () => {
    setLoading(true);
    const [stallRes, itemRes] = await Promise.all([
      supabase.from("stalls").select("id, name").order("name"),
      supabase
        .from("menu_items")
        .select("id, stall_id, name, category, price, stock, is_available, stalls(name)")
        .order("category")
        .order("name"),
    ]);
    if (stallRes.error || itemRes.error) {
      notify("error", "Could not load items: " + (stallRes.error || itemRes.error).message);
    } else {
      setStalls(stallRes.data);
      setItems(itemRes.data);
      setForm((f) => (f.stall_id ? f : { ...f, stall_id: stallRes.data[0]?.id ?? "" }));
    }
    setLoading(false);
  }, []);

  // Check the role first, then load data
  useEffect(() => {
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth?.user) return setIsAdmin(false);
      const { data } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", auth.user.id)
        .single();
      const admin = data?.role === "admin";
      setIsAdmin(admin);
      if (admin) load();
    })();
  }, [load]);

  function validate(v) {
    if (!v.name.trim()) return "Enter an item name.";
    if (!v.stall_id) return "Choose a stall.";
    const price = Number(v.price);
    if (v.price === "" || Number.isNaN(price) || price < 0) return "Price must be 0 or more.";
    const stock = Number(v.stock);
    if (v.stock === "" || !Number.isInteger(stock) || stock < 0) return "Stock must be a whole number, 0 or more.";
    return null;
  }

  async function handleAdd(e) {
    e.preventDefault();
    const problem = validate(form);
    if (problem) return notify("error", problem);
    setSaving(true);
    const { error } = await supabase.from("menu_items").insert({
      stall_id: form.stall_id,
      name: form.name.trim(),
      category: form.category,
      price: Number(form.price),
      stock: Number(form.stock),
      is_available: Number(form.stock) > 0,
    });
    setSaving(false);
    if (error) return notify("error", "Could not add item: " + error.message);
    notify("ok", `Added "${form.name.trim()}".`);
    setForm({ ...EMPTY_FORM, stall_id: form.stall_id });
    load();
  }

  function startEdit(item) {
    setEditingId(item.id);
    setDraft({
      name: item.name,
      category: item.category,
      price: String(item.price),
      stock: String(item.stock),
      is_available: item.is_available,
    });
  }

  async function saveEdit(item) {
    const problem = validate({ ...draft, stall_id: item.stall_id });
    if (problem) return notify("error", problem);
    setSaving(true);
    const { error } = await supabase
      .from("menu_items")
      .update({
        name: draft.name.trim(),
        category: draft.category,
        price: Number(draft.price),
        stock: Number(draft.stock),
        is_available: draft.is_available,
      })
      .eq("id", item.id);
    setSaving(false);
    if (error) return notify("error", "Could not save changes: " + error.message);
    notify("ok", `Saved "${draft.name.trim()}".`);
    setEditingId(null);
    load();
  }

  async function handleDelete(item) {
    if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) return;
    const { error } = await supabase.from("menu_items").delete().eq("id", item.id);
    if (error) {
      // Items that already appear in orders are protected by the foreign key (ON DELETE RESTRICT)
      return notify(
        "error",
        error.code === "23503"
          ? `"${item.name}" is part of past orders, so it can't be deleted. Mark it unavailable instead.`
          : "Could not delete item: " + error.message
      );
    }
    notify("ok", `Deleted "${item.name}".`);
    load();
  }

  if (isAdmin === null) return <p className="adm-note">Checking access…</p>;
  if (!isAdmin) return <p className="adm-note">This page is for admins only.</p>;

  const shown = items.filter((i) => i.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <section className="adm">
      <style>{css}</style>
      <h1>Manage menu</h1>
      <p className="adm-sub">Add new items, change prices and stock, or remove items.</p>

      {message && (
        <div className={"adm-msg " + message.type} role="status" onClick={() => setMessage(null)}>
          {message.text}
        </div>
      )}

      <form className="adm-form" onSubmit={handleAdd}>
        <h2>Add item</h2>
        <div className="adm-grid">
          <label>
            Name
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Lumpiang Shanghai" />
          </label>
          <label>
            Stall
            <select value={form.stall_id} onChange={(e) => setForm({ ...form, stall_id: e.target.value })}>
              {stalls.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </label>
          <label>
            Category
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label>
            Price (₱)
            <input type="number" min="0" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
          </label>
          <label>
            Stock
            <input type="number" min="0" step="1" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
          </label>
        </div>
        <button className="adm-btn primary" disabled={saving}>{saving ? "Saving…" : "Add item"}</button>
      </form>

      <div className="adm-bar">
        <h2>All items ({shown.length})</h2>
        <input className="adm-search" placeholder="Search items…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <p className="adm-note">Loading items…</p>
      ) : shown.length === 0 ? (
        <p className="adm-note">No items match. Add one above.</p>
      ) : (
        <div className="adm-scroll">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Name</th><th>Stall</th><th>Category</th><th>Price</th><th>Stock</th><th>Available</th><th></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((item) =>
                editingId === item.id ? (
                  <tr key={item.id} className="editing">
                    <td><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></td>
                    <td>{item.stalls?.name}</td>
                    <td>
                      <select value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                        {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </td>
                    <td><input type="number" min="0" step="0.01" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} /></td>
                    <td><input type="number" min="0" step="1" value={draft.stock} onChange={(e) => setDraft({ ...draft, stock: e.target.value })} /></td>
                    <td><input type="checkbox" checked={draft.is_available} onChange={(e) => setDraft({ ...draft, is_available: e.target.checked })} /></td>
                    <td className="adm-actions">
                      <button className="adm-btn primary" disabled={saving} onClick={() => saveEdit(item)}>Save</button>
                      <button className="adm-btn" onClick={() => setEditingId(null)}>Cancel</button>
                    </td>
                  </tr>
                ) : (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.stalls?.name}</td>
                    <td>{item.category}</td>
                    <td>₱{Number(item.price).toFixed(2)}</td>
                    <td>{item.stock}</td>
                    <td>{item.is_available ? "Yes" : "No"}</td>
                    <td className="adm-actions">
                      <button className="adm-btn" onClick={() => startEdit(item)}>Edit</button>
                      <button className="adm-btn danger" onClick={() => handleDelete(item)}>Delete</button>
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const css = `
.adm { max-width: 1000px; margin: 0 auto; padding: 24px 16px 48px; }
.adm h1 { margin: 0 0 4px; }
.adm h2 { font-size: 1.1rem; margin: 0 0 12px; }
.adm-sub, .adm-note { color: #666; }
.adm-note { padding: 24px 16px; }
.adm-msg { padding: 10px 14px; border-radius: 8px; margin: 14px 0; cursor: pointer; }
.adm-msg.ok { background: #e8f5e9; color: #1b5e20; }
.adm-msg.error { background: #fdecea; color: #b3261e; }
.adm-form { border: 1px solid #ddd; border-radius: 10px; padding: 16px; margin: 18px 0 28px; background: #fff; }
.adm-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 14px; }
.adm label { display: flex; flex-direction: column; gap: 4px; font-size: .85rem; color: #444; }
.adm input, .adm select { padding: 8px 10px; border: 1px solid #ccc; border-radius: 6px; font: inherit; min-width: 0; }
.adm input[type=checkbox] { width: 18px; height: 18px; }
.adm-bar { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 8px; }
.adm-bar h2 { margin: 0; }
.adm-search { min-width: 200px; }
.adm-scroll { overflow-x: auto; }
.adm-table { width: 100%; border-collapse: collapse; background: #fff; }
.adm-table th, .adm-table td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #eee; white-space: nowrap; }
.adm-table tr.editing { background: #fff7ed; }
.adm-actions { display: flex; gap: 6px; }
.adm-btn { padding: 7px 12px; border: 1px solid #ccc; background: #fff; border-radius: 6px; cursor: pointer; font: inherit; }
.adm-btn:focus-visible, .adm input:focus-visible, .adm select:focus-visible { outline: 2px solid #c2410c; outline-offset: 1px; }
.adm-btn.primary { background: #c2410c; border-color: #c2410c; color: #fff; }
.adm-btn.danger { color: #b3261e; border-color: #e6b8b4; }
.adm-btn:disabled { opacity: .6; cursor: default; }
`;