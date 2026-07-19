package com.krishimind.exception;

public class KrishiMindException extends RuntimeException {
    public KrishiMindException(String message) {
        super(message);
    }
    public KrishiMindException(String message, Throwable cause) {
        super(message, cause);
    }
}
