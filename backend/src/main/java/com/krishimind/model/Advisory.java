package com.krishimind.model;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.LocalDateTime;

@Document(collection = "advisories")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Advisory {

    @Id
    private String id;

    @Indexed
    private String userId;

    private String question;

    private String answer;

    private String language;           // hi / en

    private String cropContext;        // crop type if question is crop-specific

    private Long responseTimeMs;

    private AdvisorySource source;

    private boolean helpful;           // farmer feedback

    private LocalDateTime createdAt;

    public enum AdvisorySource { LOCAL_RAG, CLOUD_LLM, CACHED }
}
