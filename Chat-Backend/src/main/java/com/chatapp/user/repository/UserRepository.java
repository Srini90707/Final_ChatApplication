package com.chatapp.user.repository;

import com.chatapp.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, String> {

    Optional<User> findByNumber(String number);

    boolean existsByNumber(String number);

    /** Every registered push token, without loading user rows (admin broadcast). */
    @Query("SELECT DISTINCT u.fcmToken FROM User u WHERE u.fcmToken IS NOT NULL AND u.fcmToken <> ''")
    java.util.List<String> findAllFcmTokens();

    List<User> findByNumberNot(String number);

    /**
     * Discover People, paged and searched in the database: everyone except the given 10-digit ids
     * (the user, friends, blocked), optionally matching a name fragment or digits of the number.
     */
    @Query("SELECT u FROM User u WHERE RIGHT(u.number, 10) NOT IN :excluded "
            + "AND (:any = true OR LOWER(u.name) LIKE :nameLike OR u.number LIKE :digitsLike) "
            + "ORDER BY LOWER(u.name), u.number")
    org.springframework.data.domain.Slice<User> findDiscoverPage(
            @Param("excluded") java.util.Collection<String> excluded,
            @Param("any") boolean any,
            @Param("nameLike") String nameLike,
            @Param("digitsLike") String digitsLike,
            org.springframework.data.domain.Pageable pageable);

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

    /** Users whose number ends with any of the given 10-digit ids (uses idx_users_number_right10). */
    @Query("SELECT u FROM User u WHERE RIGHT(u.number, 10) IN :ids")
    List<User> findAllByLast10In(@Param("ids") java.util.Collection<String> ids);

    /**
     * A device push token belongs to whoever signed in on that device last. Without this, after
     * switching accounts on a phone the previous account's messages and calls kept ringing there.
     */
    @Modifying
    @Transactional
    @Query("UPDATE User u SET u.fcmToken = NULL WHERE u.fcmToken = :token AND u.number <> :number")
    int detachFcmTokenFromOtherUsers(@Param("token") String token, @Param("number") String number);

    /** Clears a token FCM reported as no longer registered (app uninstalled / data cleared). */
    @Modifying
    @Transactional
    @Query("UPDATE User u SET u.fcmToken = NULL WHERE u.fcmToken = :token")
    int clearFcmToken(@Param("token") String token);

    /** Logout: stop pushing this user's messages and calls to the device they left. */
    @Modifying
    @Transactional
    @Query("UPDATE User u SET u.fcmToken = NULL WHERE u.number = :number")
    int clearFcmTokenForNumber(@Param("number") String number);

    /** Admin dashboard: sign-ups per calendar day since {@code from}, as [LocalDate, Long] rows. */
    @Query("SELECT CAST(u.createdAt AS LocalDate), COUNT(u) FROM User u WHERE u.createdAt >= :from "
            + "GROUP BY CAST(u.createdAt AS LocalDate)")
    List<Object[]> countNewUsersPerDay(@Param("from") java.time.LocalDateTime from);
}
