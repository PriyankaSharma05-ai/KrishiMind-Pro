package com.krishimind;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class KrishiMindApplication {

    public static void main(String[] args) {

        SpringApplication.run(KrishiMindApplication.class, args);
    }
}
