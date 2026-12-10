"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ExternalLink, Loader2, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import CatalogCoverPicker from "@/components/admin/products/CatalogCoverPicker";
import ImageUploader from "@/components/admin/products/ImageUploader";
import VariantManager, { newKey, type VariantRow } from "@/components/admin/products/VariantManager";
import Toggle from "@/components/admin/Toggle";
import { btnInk, btnLine, Field, field, SectionTitle } from "@/components/admin/ui";
import Overlay from "@/components/ui/Overlay";
import { CATEGORIES } from "@/lib/categories";
import { adminFetch, centsToInput } from "@/lib/client/admin";
import type { AdminProductForm } from "@/lib/admin/queries";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

const EMPTY: AdminProductForm = {
  id: null,
  slug: "",
  name: "",
  sku: "",
  description: "",
  category: "BELTS",
  price: 0,
  compareAt: null,
  material: "",
  images: [],
  coverImage: null,
  colorSwatches: {},
  defaultColor: null,
  featured: false,
  heroFeatured: false,
  isActive: true,
  variants: [],
  orderCount: 0,
};

function Section({ title, children, hint }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-hairline pt-7">
      <SectionTitle>{title}</SectionTitle>
      {hint && <p className="mt-2 text-xs text-taupe">{hint}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default function ProductForm({ product }: { product?: AdminProductForm }) {
  const router = useRouter();
  const initial = product ?? EMPTY;
  const isNew = !initial.id;

  const [name, setName] = useState(initial.name);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [sku, setSku] = useState(initial.sku);
  const [category, setCategory] = useState(initial.category);
  const [price, setPrice] = useState(centsToInput(initial.price || null));
  const [compareAt, setCompareAt] = useState(centsToInput(initial.compareAt));
  const [material, setMaterial] = useState(initial.material);
  const [description, setDescription] = useState(initial.description);
  const [images, setImages] = useState(initial.images);
  const [coverImage, setCoverImage] = useState<string | null>(initial.coverImage);
  const [colorSwatches, setColorSwatches] = useState<Record<string, string>>(initial.colorSwatches);
  const [featured, setFeatured] = useState(initial.featured);
  const [heroFeatured, setHeroFeatured] = useState(initial.heroFeatured);
  const [isActive, setIsActive] = useState(initial.isActive);
  const [variants, setVariants] = useState<VariantRow[]>(initial.variants.map((v) => ({ ...v, key: v.id ?? newKey() })));

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    const body = {
      name,
      slug: slug || slugify(name),
      sku,
      category,
      price,
      compareAt,
      material,
      description,
      images,
      coverImage,
      colorSwatches,
      featured,
      heroFeatured,
      isActive,
      variants: variants.map(({ id, color, size, sku, stock }) => ({ id, color, size: size || "One Size", sku, stock })),
    };
    const res = await adminFetch<{ id: string; slug: string; variants?: Omit<VariantRow, "key">[] }>(isNew ? "/api/admin/products" : `/api/admin/products/${initial.id}`, {
      method: isNew ? "POST" : "PUT",
      body,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    if (isNew) {
      router.replace(`/admin/products/${res.data.id}?created=1`);
      return;
    }
    setSlug(res.data.slug);
    if (res.data.variants) setVariants(res.data.variants.map((v) => ({ ...v, key: v.id ?? newKey() })));
    setSaved(true);
    router.refresh();
  }

  async function remove() {
    setBusy(true);
    const res = await adminFetch(`/api/admin/products/${initial.id}`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      setConfirmDelete(false);
      return;
    }
    router.replace("/admin/products");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-10 xl:grid-cols-[1fr_300px]">
      <div className="min-w-0 space-y-10">
        <Link href="/admin/products" className="inline-flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-taupe hover:text-cognac">
          <ArrowLeft className="size-3.5" strokeWidth={1.25} /> All products
        </Link>

        <Section title="The piece">
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Name" className="md:col-span-2">
              <input
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!slugTouched) setSlug(slugify(e.target.value));
                }}
                placeholder="The Ranchero Belt"
                className={`${field} font-serif text-xl`}
              />
            </Field>
            <Field label="URL slug" hint={slug ? `/product/${slug}` : "Generated from the name"}>
              <input
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(slugify(e.target.value));
                }}
                className={field}
              />
            </Field>
            <Field label="Base SKU" hint="Variant SKUs are generated from this.">
              <input
                required
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                placeholder="HT-BEL-004"
                className={`${field} font-display text-xs tracking-[0.1em]`}
              />
            </Field>
            <Field label="Category">
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={field}>
                {CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Material">
              <input value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="Full-grain vegetable-tanned leather" className={field} />
            </Field>
            <Field label="Description" className="md:col-span-2">
              <textarea
                required
                rows={6}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className={`${field} resize-y leading-relaxed`}
              />
            </Field>
          </div>
        </Section>

        <Section title="Catalog Cover" hint="The 640 × 850 image used for this product in the category grid.">
          <CatalogCoverPicker value={coverImage} images={images} onChange={setCoverImage} />
        </Section>

        <Section title="Photography" hint="Product photos (color galleries on the product page). Without a Catalog Cover the first photo is used in the grid. Uploads are saved to /public/uploads/.">
          <ImageUploader images={images} onChange={setImages} />
        </Section>

        <Section title="Variants & stock" hint="Each color × size has its own SKU and live stock count; SKUs fill in from the base SKU as you pick colors and sizes. Product stock is their sum.">
          <VariantManager
            rows={variants}
            onChange={setVariants}
            baseSku={sku}
            category={category}
            swatches={colorSwatches}
            onSwatchesChange={setColorSwatches}
            defaultColor={initial.defaultColor}
          />
        </Section>
      </div>

      <aside className="xl:sticky xl:top-10 xl:self-start">
        <div className="space-y-8 border border-hairline bg-cream p-6">
          <div>
            <SectionTitle>Pricing · USD</SectionTitle>
            <div className="mt-5 grid grid-cols-2 gap-4">
              <Field label="Price">
                <input required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="185" className={field} />
              </Field>
              <Field label="Compare at">
                <input inputMode="decimal" value={compareAt} onChange={(e) => setCompareAt(e.target.value)} placeholder="—" className={field} />
              </Field>
            </div>
            <p className="mt-2 text-xs text-taupe">Shoppers see this converted at the house exchange rates.</p>
          </div>

          <div className="space-y-4 border-t border-hairline pt-6">
            <SectionTitle>Visibility</SectionTitle>
            <Toggle checked={isActive} onChange={setIsActive} label="Live in the store" description="Off hides it from the shop, search and checkout." />
            <Toggle checked={featured} onChange={setFeatured} label="Featured" description="Shown first in the shop and best sellers." />
            <Toggle checked={heroFeatured} onChange={setHeroFeatured} label="3D hero" description="Pinned to the home page tilt showcase (first three)." />
          </div>

          <div className="space-y-3 border-t border-hairline pt-6">
            {error && (
              <p role="alert" className="text-sm text-cognac">
                {error}
              </p>
            )}
            {saved && !error && (
              <p role="status" className="text-sm text-ink">
                Saved — the storefront is updated.
              </p>
            )}
            <button type="submit" disabled={busy} className={`${btnInk} w-full py-3.5`}>
              {busy && <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} />}
              {isNew ? "Create product" : "Save changes"}
            </button>
            {!isNew && (
              <div className="flex items-center justify-between pt-2">
                <a href={`/product/${slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.26em] text-taupe hover:text-cognac">
                  View in store <ExternalLink className="size-3" strokeWidth={1.5} />
                </a>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.26em] text-taupe hover:text-cognac"
                >
                  <Trash2 className="size-3" strokeWidth={1.5} /> Delete
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      <Overlay open={confirmDelete} onClose={() => setConfirmDelete(false)} label="Delete product" panelClassName="!max-w-md">
        <div className="p-8">
          <p className="font-display text-[10px] uppercase tracking-[0.35em] text-cognac">Delete permanently</p>
          <h2 className="mt-3 font-serif text-3xl">{name || "This product"}</h2>
          <p className="mt-4 text-sm leading-relaxed text-taupe">
            This removes the product, its {variants.length} variants and its reviews. It can&rsquo;t be undone.
            {initial.orderCount > 0 && ` ${initial.orderCount} past order lines keep their own snapshot.`} To hide it instead, switch off
            &ldquo;Live in the store&rdquo;.
          </p>
          <div className="mt-8 flex gap-3">
            <button type="button" onClick={remove} disabled={busy} className={btnInk}>
              {busy && <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} />} Delete
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className={btnLine}>
              Keep it
            </button>
          </div>
        </div>
      </Overlay>
    </form>
  );
}
