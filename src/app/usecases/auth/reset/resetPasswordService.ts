export default interface ResetPasswordService {
    requestReset(email: string): Promise<boolean>;
    confirmReset(token: string, newPassword: string): Promise<boolean>;
    adminReset(adminRole: string, targetEmailOrId: string, newPassword: string, userId?: string): Promise<boolean>;
}
