"use client";

import { useState } from "react";
import { Field, Input, Select } from "@/components/ui/form";
import { MaskedInput } from "@/components/ui/masked-input";
import { onlyDigits, UFS } from "@/lib/documents";

type Address = { zipCode: string; street: string; district: string; city: string; state: string };

/**
 * Campos de endereço com busca pelo CEP (ViaCEP, serviço público e gratuito).
 * Fica dentro de um grid de 6 colunas. Nomes: zipCode, street, addressNumber, complement, district, city, state.
 */
export function AddressFields({ initial }: { initial: Record<string, string | undefined> }) {
  const [address, setAddress] = useState<Address>({
    zipCode: initial.zipCode ?? "",
    street: initial.street ?? "",
    district: initial.district ?? "",
    city: initial.city ?? "",
    state: initial.state ?? "",
  });
  const [cepStatus, setCepStatus] = useState<"idle" | "loading" | "notfound" | "error">("idle");

  async function lookupCep(value: string) {
    const cep = onlyDigits(value);
    if (cep.length !== 8) return;
    setCepStatus("loading");
    try {
      const response = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await response.json();
      if (data.erro) {
        setCepStatus("notfound");
        return;
      }
      setAddress((a) => ({
        ...a,
        street: data.logradouro || a.street,
        district: data.bairro || a.district,
        city: data.localidade || a.city,
        state: data.uf || a.state,
      }));
      setCepStatus("idle");
    } catch {
      setCepStatus("error");
    }
  }

  const set = (key: keyof Address) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setAddress({ ...address, [key]: event.target.value });

  return (
    <>
      <Field label="CEP" htmlFor="zipCode" className="sm:col-span-2">
        <MaskedInput
          mask="cep"
          id="zipCode"
          name="zipCode"
          value={address.zipCode}
          onValueChange={(zipCode) => {
            setAddress((a) => ({ ...a, zipCode }));
            // Busca assim que o CEP fica completo, sem precisar sair do campo.
            if (onlyDigits(zipCode).length === 8) lookupCep(zipCode);
          }}
        />
        {cepStatus === "loading" && <p className="mt-1 text-xs text-slate-500">Buscando endereço...</p>}
        {cepStatus === "notfound" && <p className="mt-1 text-xs text-amber-700">CEP não encontrado. Preencha o endereço manualmente.</p>}
        {cepStatus === "error" && <p className="mt-1 text-xs text-amber-700">Não foi possível buscar o CEP agora. Preencha o endereço manualmente.</p>}
      </Field>
      <Field label="Rua" htmlFor="street" className="sm:col-span-4">
        <Input id="street" name="street" value={address.street} onChange={set("street")} />
      </Field>
      <Field label="Número" htmlFor="addressNumber" className="sm:col-span-1">
        <Input id="addressNumber" name="addressNumber" defaultValue={initial.addressNumber} />
      </Field>
      <Field label="Complemento" htmlFor="complement" className="sm:col-span-2">
        <Input id="complement" name="complement" defaultValue={initial.complement} />
      </Field>
      <Field label="Bairro" htmlFor="district" className="sm:col-span-3">
        <Input id="district" name="district" value={address.district} onChange={set("district")} />
      </Field>
      <Field label="Cidade" htmlFor="city" className="sm:col-span-4">
        <Input id="city" name="city" value={address.city} onChange={set("city")} />
      </Field>
      <Field label="UF" htmlFor="state" className="sm:col-span-2">
        <Select id="state" name="state" value={address.state} onChange={set("state")} placeholder="UF">
          <option value="">—</option>
          {UFS.map((uf) => (
            <option key={uf} value={uf}>{uf}</option>
          ))}
        </Select>
      </Field>
    </>
  );
}
