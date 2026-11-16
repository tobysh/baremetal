/**
 * The security courses (`path: "security"`) teach attack and malware techniques against simulated
 * targets. Running their code needs a signed-in account that has accepted the lab rules once.
 * Bump the version when the wording in `content/legal/terms.md` ("Security lessons") changes
 * materially, so everyone is asked again.
 */
export const SECURITY_ACK_VERSION = "2026-11";

export const isSecurityTrack = (track: { path: string }) => track.path === "security";

export const securityAckCurrent = (user: { securityAckVersion?: string | null } | null | undefined) => user?.securityAckVersion === SECURITY_ACK_VERSION;
