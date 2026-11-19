import type { Metadata } from "next";
import { Suspense } from "react";
import AddressBook from "@/components/account/AddressBook";
import { getAddresses } from "@/lib/account";

export const metadata: Metadata = { title: "Addresses" };

async function Addresses() {
  const addresses = await getAddresses();
  return <AddressBook addresses={addresses} />;
}

export default function AddressesPage() {
  return (
    <>
      <h1 className="font-serif text-[clamp(2.75rem,6vw,5rem)] font-light leading-none">
        Saved <em className="text-cognac">addresses</em>
      </h1>
      <Suspense fallback={<div className="mt-10 h-64 animate-pulse bg-bone/[0.02]" />}>
        <Addresses />
      </Suspense>
    </>
  );
}
