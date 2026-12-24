package com.chatapp.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SlowRequestLogFilterTest {

    @Test
    void masksPhoneNumbersInPaths() {
        assertEquals("/messages/*", SlowRequestLogFilter.maskNumbers("/messages/+919876543210"));
        assertEquals("/user/retrive/*", SlowRequestLogFilter.maskNumbers("/user/retrive/9876543210"));
        assertEquals("/connection/discover/page", SlowRequestLogFilter.maskNumbers("/connection/discover/page"));
        assertEquals("/calls/42/end", SlowRequestLogFilter.maskNumbers("/calls/42/end"));
    }

    @Test
    void skipsWebSocketPathsAndCanBeTurnedOff() {
        SlowRequestLogFilter on = new SlowRequestLogFilter(1000);
        assertTrue(on.shouldNotFilter(new MockHttpServletRequest("GET", "/ws")));
        assertTrue(on.shouldNotFilter(new MockHttpServletRequest("GET", "/ws-sockjs/info")));
        assertFalse(on.shouldNotFilter(new MockHttpServletRequest("GET", "/messages/conversations/latest")));
        assertTrue(new SlowRequestLogFilter(0).shouldNotFilter(new MockHttpServletRequest("GET", "/messages")));
    }

    @Test
    void passesRequestsThroughUnchanged() throws Exception {
        MockHttpServletResponse response = new MockHttpServletResponse();
        MockFilterChain chain = new MockFilterChain();
        new SlowRequestLogFilter(1).doFilter(new MockHttpServletRequest("GET", "/health"), response, chain);
        assertEquals(200, response.getStatus());
        assertTrue(chain.getRequest() != null, "the request must reach the rest of the chain");
    }
}
