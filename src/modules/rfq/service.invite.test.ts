import { describe, it, expect, vi, beforeEach } from "vitest";
import { inviteUmkm } from "./service";
import * as repo from "./repo";

vi.mock("./repo");
vi.mock("@/modules/audit/service");

describe("PBI-138: inviteUmkm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("menolak industri yang bukan pemilik RFQ", async () => {
    vi.mocked(repo.findRfqById).mockResolvedValue({
      id: "rfq-1",
      rfqNumber: "RFQ-0007",
      industryOrgId: "org-owner",
      status: "OPEN",
    } as never);

    await expect(
      inviteUmkm(
        { rfqId: "rfq-1", umkmOrgId: "org-umkm" },
        "org-lain",
        "user-1"
      )
    ).rejects.toThrow(/tidak berhak/i);

    expect(repo.createInvitation).not.toHaveBeenCalled();
  });

  it("menolak undangan untuk RFQ yang belum OPEN", async () => {
    vi.mocked(repo.findRfqById).mockResolvedValue({
      id: "rfq-1",
      rfqNumber: "RFQ-0007",
      industryOrgId: "org-owner",
      status: "DRAFT",
    } as never);

    await expect(
      inviteUmkm(
        { rfqId: "rfq-1", umkmOrgId: "org-umkm" },
        "org-owner",
        "user-1"
      )
    ).rejects.toThrow(/OPEN/i);

    expect(repo.createInvitation).not.toHaveBeenCalled();
  });

  it("menolak UMKM yang belum VERIFIED", async () => {
    vi.mocked(repo.findRfqById).mockResolvedValue({
      id: "rfq-1",
      rfqNumber: "RFQ-0007",
      industryOrgId: "org-owner",
      status: "OPEN",
    } as never);
    vi.mocked(repo.findUmkmOrgById).mockResolvedValue({
      id: "org-umkm",
      name: "Konveksi Sinar Jaya",
      verificationStatus: "PENDING",
    } as never);

    await expect(
      inviteUmkm(
        { rfqId: "rfq-1", umkmOrgId: "org-umkm" },
        "org-owner",
        "user-1"
      )
    ).rejects.toThrow(/terverifikasi/i);

    expect(repo.createInvitation).not.toHaveBeenCalled();
  });

  it("menyimpan undangan untuk UMKM VERIFIED milik RFQ sendiri", async () => {
    vi.mocked(repo.findRfqById).mockResolvedValue({
      id: "rfq-1",
      rfqNumber: "RFQ-0007",
      industryOrgId: "org-owner",
      status: "OPEN",
    } as never);
    vi.mocked(repo.findUmkmOrgById).mockResolvedValue({
      id: "org-umkm",
      name: "CV Karya Mandiri Konveksi",
      verificationStatus: "VERIFIED",
    } as never);
    vi.mocked(repo.createInvitation).mockResolvedValue({
      id: "inv-1",
      rfqId: "rfq-1",
      umkmOrgId: "org-umkm",
    } as never);

    const result = await inviteUmkm(
      { rfqId: "rfq-1", umkmOrgId: "org-umkm" },
      "org-owner",
      "user-1"
    );

    expect(repo.createInvitation).toHaveBeenCalledWith("rfq-1", "org-umkm");
    expect(result.id).toBe("inv-1");
  });
});
