package com.chatapp.user.repository;

import com.chatapp.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, String> {

    Optional<User> findByNumber(String number);

    boolean existsByNumber(String number);

    List<User> findByNumberNot(String number);

    @Query("SELECT u FROM User u WHERE u.number = :number OR (LENGTH(u.number) >= 10 AND LENGTH(:number) >= 10 AND RIGHT(u.number, 10) = RIGHT(:number, 10))")
    Optional<User> findByPhoneNormalizedQuery(@Param("number") String number);

    /**
     * Finds a user by phone number, tolerating country-code / formatting differences.
     *
     * Tries an exact primary-key lookup first (index seek). Only when that misses does it run the
     * format-tolerant query, which matches on the last 10 digits. The result is the same user the
     * format-tolerant query alone would return, but the common case no longer scans the table.
     */
    default Optional<User> findByPhoneNormalized(String number) {
        if (number == null) {
            return Optional.empty();
        }
        Optional<User> exact = findById(number);
        if (exact.isPresent()) {
            return exact;
        }
        return findByPhoneNormalizedQuery(number);
    }

    @Query("SELECT u FROM User u WHERE u.number = :number OR (LENGTH(u.number) >= 10 AND LENGTH(:number) >= 10 AND RIGHT(u.number, 10) = RIGHT(:number, 10))")
    List<User> findAllByPhoneNormalized(@Param("number") String number);
}
