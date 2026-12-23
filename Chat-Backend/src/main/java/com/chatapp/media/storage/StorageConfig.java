package com.chatapp.media.storage;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(StorageProperties.class)
public class StorageConfig {

    @Bean
    public StorageService storageService(StorageProperties props) {
        return props.isS3()
                ? new S3StorageService(props.getS3())
                : new LocalStorageService(props.getLocalDir());
    }
}
