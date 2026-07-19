package com.krishimind.service;

import com.krishimind.dto.SensorDTO;
import com.krishimind.exception.KrishiMindException;
import com.krishimind.model.SensorData;
import com.krishimind.repository.SensorDataRepository;
import com.krishimind.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Random;

@Slf4j
@Service
@RequiredArgsConstructor
public class SensorService {

    private final SensorDataRepository sensorRepo;
    private final UserRepository userRepo;
    private final SimpMessagingTemplate messagingTemplate;

    // ---- Save incoming sensor reading from Arduino ----

    public SensorDTO.SensorResponse saveSensorReading(String userId, SensorDTO.SensorRequest request) {
        if (!userRepo.existsById(userId)) {
            throw new KrishiMindException("User not found: " + userId);
        }

        SensorData sensor = SensorData.builder()
                .userId(userId)
                .soilMoisture(request.getSoilMoisture())
                .temperature(request.getTemperature())
                .humidity(request.getHumidity())
                .soilPH(request.getSoilPH())
                .nitrogen(request.getNitrogen())
                .phosphorus(request.getPhosphorus())
                .potassium(request.getPotassium())
                .electricalConductivity(request.getElectricalConductivity())
                .fieldName(request.getFieldName())
                .latitude(request.getLatitude())
                .longitude(request.getLongitude())
                .deviceId(request.getDeviceId())
                .recordedAt(LocalDateTime.now())
                .build();
        sensor.computeStatus();

        SensorData saved = sensorRepo.save(sensor);
        SensorDTO.SensorResponse response = SensorDTO.SensorResponse.from(saved);

        // Attach alert if soil is DRY or WATERLOGGED
        if (saved.getSoilStatus() == SensorData.SoilStatus.DRY) {
            response.setAlertMessage("⚠ मिट्टी बहुत सूखी है — तुरंत सिंचाई करें!");
        } else if (saved.getSoilStatus() == SensorData.SoilStatus.WATERLOGGED) {
            response.setAlertMessage("⚠ जल भराव — drainage जांचें!");
        }

        // Broadcast via WebSocket to all subscribers of this user's topic
        messagingTemplate.convertAndSend("/topic/sensors/" + userId, response);
        log.debug("Sensor reading saved and broadcast for user {}", userId);

        return response;
    }

    // ---- Fetch latest reading ----

    public Optional<SensorDTO.SensorResponse> getLatestReading(String userId) {
        return sensorRepo.findTopByUserIdOrderByRecordedAtDesc(userId)
                .map(SensorDTO.SensorResponse::from);
    }

    // ---- Fetch paginated history ----

    public Page<SensorDTO.SensorResponse> getHistory(String userId, int page, int size) {
        return sensorRepo.findByUserIdOrderByRecordedAtDesc(userId, PageRequest.of(page, size))
                .map(SensorDTO.SensorResponse::from);
    }

    // ---- Fetch weekly trend (last 7 days) ----

    public List<SensorDTO.SensorResponse> getWeeklyTrend(String userId) {
        LocalDateTime from = LocalDateTime.now().minusDays(7);
        return sensorRepo.findByUserIdAndRecordedAtBetweenOrderByRecordedAtAsc(
                        userId, from, LocalDateTime.now()
                ).stream()
                .map(SensorDTO.SensorResponse::from)
                .toList();
    }

    // ---- Scheduled: simulate demo sensor ticks every 30s ----

    @Scheduled(fixedDelay = 30_000)
    public void broadcastDemoSensorTick() {
        Random rnd = new Random();
        SensorDTO.SensorResponse demo = SensorDTO.SensorResponse.builder()
                .soilMoisture(60 + rnd.nextDouble() * 25)
                .temperature(29 + rnd.nextDouble() * 8)
                .humidity(50 + rnd.nextDouble() * 30)
                .soilPH(6.0 + rnd.nextDouble() * 1.5)
                .nitrogen(30 + rnd.nextDouble() * 20)
                .phosphorus(12 + rnd.nextDouble() * 10)
                .potassium(20 + rnd.nextDouble() * 15)
                .soilStatus(SensorData.SoilStatus.OPTIMAL)
                .recordedAt(LocalDateTime.now())
                .build();

        messagingTemplate.convertAndSend("/topic/sensors/demo", demo);
    }
}
