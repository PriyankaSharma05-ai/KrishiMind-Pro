package com.krishimind.repository;

import com.krishimind.model.CropReport;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.Aggregation;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CropReportRepository extends MongoRepository<CropReport, String> {

    Page<CropReport> findByUserIdOrderByCreatedAtDesc(String userId, Pageable pageable);

    List<CropReport> findTop5ByUserIdOrderByCreatedAtDesc(String userId);

    long countByUserIdAndDiseaseDetectedTrue(String userId);

    @Aggregation(pipeline = {
            "{ $match: { userId: ?0 } }",
            "{ $group: { _id: '$cropType', cnt: { $sum: 1 } } }",
            "{ $sort: { cnt: -1 } }"
    })
    List<CropTypeStat> cropTypeStats(String userId);

    @Aggregation(pipeline = {
            "{ $match: { diseaseDetected: true } }",
            "{ $group: { _id: null, avgConfidence: { $avg: '$confidenceScore' } } }"
    })
    Double avgDetectionConfidence();

    interface CropTypeStat {
        String get_id();   // crop type
        long getCnt();
    }
}
