import { loadPlatformConfig } from "@/modules/admin/service";
import {
  acceptPartialLotInDb,
  activateBackupLotInDb,
  cancelFailedLotInDb,
  listBackupQuotationLots,
} from "./lot-qc-repo";

export async function cancelFailedLot(input: {
  orderId: string;
  industryOrgId: string;
  actorId: string;
}) {
  return cancelFailedLotInDb(input);
}

export async function acceptPartialLot(input: {
  orderId: string;
  industryOrgId: string;
  actorId: string;
}) {
  const config = await loadPlatformConfig();
  return acceptPartialLotInDb({
    ...input,
    commissionPercent: config.params.commissionPercent,
  });
}

export async function activateBackupLot(input: {
  orderId: string;
  industryOrgId: string;
  backupQuotationLotId: string;
  actorId: string;
}) {
  return activateBackupLotInDb(input);
}

export async function getBackupLots(rfqLotId: string) {
  return listBackupQuotationLots(rfqLotId);
}
