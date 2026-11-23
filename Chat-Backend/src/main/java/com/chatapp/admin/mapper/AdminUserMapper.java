package com.chatapp.admin.mapper;

import com.chatapp.admin.dto.AdminUserDto;
import com.chatapp.admin.entity.AdminUser;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import java.util.List;

@Mapper(componentModel = "spring")
public interface AdminUserMapper {

    AdminUserDto toDto(AdminUser adminUser);

    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    AdminUser toEntity(AdminUserDto adminUserDto);

    List<AdminUserDto> toDtoList(List<AdminUser> adminUsers);


}
