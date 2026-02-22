import * as crypto from "crypto";

export const genSessionId = () => {
    const result = crypto.randomUUID();
    return result;
};

export const getRandState = () => {
    const result = crypto.randomBytes(32).toString('base64url');
    return result;
}
