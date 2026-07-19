package com.krishimind.repository;

import com.krishimind.model.SensorData;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.Aggregation;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface SensorDataRepository extends MongoRepository<SensorData, String> {

    Page<SensorData> findByUserIdOrderByRecordedAtDesc(String userId, Pageable pageable);

    Optional<SensorData> findTopByUserIdOrderByRecordedAtDesc(String userId);

    List<SensorData> findByUserIdAndRecordedAtBetweenOrderByRecordedAtAsc(
            String userId, LocalDateTime from, LocalDateTime to
    );

    @Aggregation(pipeline = {
            "{ $match: { userId: ?0, recordedAt: { $gte: ?1 } } }",
            "{ $group: { _id: null, avg: { $avg: '$soilMoisture' } } }"
    })
    Double avgMoistureAfter(String userId, LocalDateTime from);

    @Aggregation(pipeline = {
            "{ $match: { userId: ?0, recordedAt: { $gte: ?1 } } }",
            "{ $group: { _id: null, avg: { $avg: '$temperature' } } }"
    })
    Double avgTemperatureAfter(String userId, LocalDateTime from);

    Optional<SensorData> findFirstByDeviceIdOrderByRecordedAtDesc(String deviceId);
}
