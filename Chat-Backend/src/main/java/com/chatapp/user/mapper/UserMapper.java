package com.chatapp.user.mapper;

import com.chatapp.user.dto.UserDto;
import com.chatapp.user.entity.User;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import java.util.List;

@Mapper(componentModel = "spring")
public interface UserMapper {

    @Mapping(target = "profileImage", source = "profileImageUrl")
    UserDto toDto(User user);

    // Photos are stored through AvatarStorageService, never copied from a request.
    @Mapping(target = "profileImageUrl", ignore = true)
    @Mapping(target = "createdAt", ignore = true)
    @Mapping(target = "updatedAt", ignore = true)
    User toEntity(UserDto userDto);

    List<UserDto> toDtoList(List<User> users);

    List<User> toEntityList(List<UserDto> userDtos);
}
