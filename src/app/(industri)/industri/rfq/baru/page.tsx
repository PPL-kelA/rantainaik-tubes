import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { findRfqByNumber } from "@/modules/rfq/repo";
import { RfqWizardClient, type InitialRfqData } from "./RfqWizardClient";

export default async function NewRfqWizardPage({
  searchParams,
}: {
  searchParams?: Promise<{ visibility?: string; from?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/login");
  }

  if (session.user.role !== "INDUSTRY") {
    redirect("/umkm");
  }

  const sp = searchParams ? await searchParams : {};
  const defaultVisibility =
    sp.visibility === "UNDANGAN" ? "UNDANGAN" : "TERBUKA";

  let initialRfq: InitialRfqData | undefined;
  if (sp.from) {
    const src = await findRfqByNumber(sp.from);
    if (src && src.industryOrgId === session.user.organizationId) {
      const refStd =
        src.referenceStandard && typeof src.referenceStandard === "object"
          ? (src.referenceStandard as Record<string, unknown>)
          : null;
      const relTerms =
        src.releaseTerms && typeof src.releaseTerms === "object"
          ? (src.releaseTerms as Record<string, unknown>)
          : null;
      const evalW =
        src.evaluationWeights && typeof src.evaluationWeights === "object"
          ? (src.evaluationWeights as Record<string, unknown>)
          : null;
      const rawStage1 = Number(relTerms?.stage1Percent);
      const itemIndexById = new Map(src.items.map((it, i) => [it.id, i]));

      initialRfq = {
        sourceRfqNumber: src.rfqNumber,
        categoryType: src.categoryType,
        title: `[Negosiasi] ${src.title}`,
        contextDescription: src.contextDescription ?? "",
        visibility: defaultVisibility,
        allocationMode: src.allocationMode,
        maxLotsPerUmkm: src.maxLotsPerUmkm,
        materialConsistencyRule:
          (src.materialConsistencyRule as InitialRfqData["materialConsistencyRule"]) ??
          "SATU_SUMBER",
        goldenSampleType:
          (refStd?.goldenSampleType as InitialRfqData["goldenSampleType"]) ??
          "TECH_PACK_AND_SAMPLE",
        dimensionTolerance:
          typeof refStd?.dimensionTolerance === "string"
            ? refStd.dimensionTolerance
            : "±1 cm",
        colorReference:
          typeof refStd?.colorReference === "string"
            ? refStd.colorReference
            : "",
        aqlStandard:
          typeof refStd?.aqlStandard === "string" ? refStd.aqlStandard : "2.5",
        pricePolicy:
          (src.pricePolicy as InitialRfqData["pricePolicy"]) ?? "PAY_AS_BID",
        allowBackupLot: src.allowBackupLot,
        needSample: src.needSample,
        sampleCostBearer: src.sampleCostBearer ?? "DIKREDITKAN",
        sampleCount: src.sampleCount ?? 1,
        sampleDeadlineDays: src.sampleDeadlineDays ?? 7,
        qaDeadline: src.qaDeadline?.toISOString().slice(0, 10) ?? "",
        quotationDeadline: src.quotationDeadline.toISOString().slice(0, 10),
        targetDeliveryDate: src.targetDeliveryDate.toISOString().slice(0, 10),
        deliveryLocation: src.deliveryLocation,
        stage1Percent:
          Number.isInteger(rawStage1) && rawStage1 >= 10 && rawStage1 <= 70
            ? rawStage1
            : 30,
        indicativeBudget: src.indicativeBudget
          ? String(Number(src.indicativeBudget))
          : "",
        evalWeights: {
          price: Number(evalW?.price ?? 35),
          compliance: Number(evalW?.compliance ?? 25),
          timeline: Number(evalW?.timeline ?? 20),
          reputation: Number(evalW?.reputation ?? 20),
        },
        items: src.items.map((it) => ({
          name: it.name,
          fabricType: it.fabricType,
          gsmMin: it.gsmMin,
          gsmMax: it.gsmMax,
          color: it.color,
          materialProvidedByBuyer: it.materialProvidedByBuyer,
          referencePhotoUrl: it.referencePhotoUrl ?? "",
          techPackUrl: it.techPackUrl ?? "",
          constructionNotes: it.constructionNotes ?? "",
          decorationType: it.decorationType ?? "TIDAK_ADA",
          decorationPlacement: it.decorationPlacement ?? "",
          labelPackingNotes: it.labelPackingNotes ?? "",
          quantityTolerancePercent: it.quantityTolerancePercent ?? 3.0,
          dimensionTolerance: it.dimensionTolerance ?? "±1 cm",
          aqlStandard: it.aqlStandard ?? "AQL 2.5",
          needLabTest: it.needLabTest,
          totalQuantity: it.totalQuantity,
          sizes: it.sizes.map((s) => ({ size: s.size, quantity: s.quantity })),
        })),
        lots: src.lots.map((lot) => ({
          name: lot.name,
          qtyTotal: lot.qtyTotal,
          sizes: lot.sizes.map((s) => ({
            itemIndex: itemIndexById.get(s.rfqItemId) ?? 0,
            size: s.size,
            quantity: s.quantity,
          })),
        })),
      };
    }
  }

  return (
    <RfqWizardClient
      userOrgId={session.user.organizationId || ""}
      userName={session.user.name || "Perusahaan Industri"}
      defaultVisibility={defaultVisibility}
      initialRfq={initialRfq}
    />
  );
}
