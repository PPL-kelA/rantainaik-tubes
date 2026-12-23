import { loadPlatformConfig } from "@/modules/admin/service";
import { cancelOrderBeforeMaterialInDb } from "./cancellation-repo";

export async function cancelOrderBeforeMaterial(input: {
  orderId: string;
  industryOrgId: string;
  actorId: string;
}) {
  const config = await loadPlatformConfig();
  return cancelOrderBeforeMaterialInDb({
    ...input,
    cancellationFeePercent: config.params.cancellationFeePercent,
  });
}
