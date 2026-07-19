package com.krishimind.repository;

import com.krishimind.model.Advisory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AdvisoryRepository extends MongoRepository<Advisory, String> {

    Page<Advisory> findByUserIdOrderByCreatedAtDesc(String userId, Pageable pageable);

    List<Advisory> findTop20ByUserIdOrderByCreatedAtDesc(String userId);
}
