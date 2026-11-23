package com.chatapp.admin.repository;

import com.chatapp.admin.entity.AdminUser;
import org.springframework.data.jpa.repository.JpaRepository;


import java.util.Optional;


public interface AdminUserRepository extends JpaRepository<AdminUser, String> {

   
    Optional<AdminUser> findByEmail(String email);
}
