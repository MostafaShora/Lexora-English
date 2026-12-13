import { ErrorRequestHandler } from "express";
import { HTTPSTATUS } from "../config/http.config";
import { AppError, ErrorCodes } from "../utils/app-error";

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
    if (res.headersSent) {
        next(error);
        return;
    }
    if (error instanceof AppError) {
        res.status(error.statusCode).json({
            message: error.message,
            errorCode: error.errorCode,
        });
        return;
    }

    const isProduction = process.env["NODE_ENV"] === "production";
    res.status(HTTPSTATUS.INTERNAL_SERVER_ERROR).json({
        message: "Internal Server Error",
        ...(isProduction ? {} : {
            error: error instanceof Error ? error.message : "Something went wrong",
        }),
        errorCode: ErrorCodes.ERR_INTERNAL,
    });
}