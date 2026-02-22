import * as crypto from "crypto";
import { Result, ResultAsync } from "neverthrow";

export const genSessionId = () => {
    const result = crypto.randomUUID();
    return result;
};

export const getRandState = () => {
    const result = crypto.randomBytes(32).toString('base64url');
    return result;
}

export const isCloseToExpiry = ({ timeMs }: { timeMs: number }) => {
    const now = Math.floor(Date.now() / 1000);
    const timeLeft = timeMs - now;
    const threshold = 60 * 5; // 5 minutes
    const isClose = timeLeft < threshold;
    return isClose;
}

export const toResultAsync = <T, E>(promiseProvider: () => Promise<Result<T, E>>) => {
    return ResultAsync.fromThrowable(async () => {
        const result = await promiseProvider();
        if (result.isErr()) {
            throw result.error;
        }
        return result.value;
    }, (e) => e as E);
}
